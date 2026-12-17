package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
)

type fakeProvider struct{ called bool }

func (f *fakeProvider) AuthorizationURL(state, redirectURI string) string {
	return "https://auth.example/authorize?state=" + state
}

func (f *fakeProvider) Authenticate(ctx context.Context, code string) (auth.Identity, error) {
	f.called = true
	return auth.Identity{WorkOSUserID: "user_01", Email: "a@example.com", SessionID: "session_01"}, nil
}

func (f *fakeProvider) LogoutURL(sessionID, returnTo string) string {
	return "https://auth.example/logout?session_id=" + sessionID + "&return_to=" + url.QueryEscape(returnTo)
}

type fakeUsers struct{ users map[string]store.User }

func (f *fakeUsers) Upsert(ctx context.Context, workosUserID, email string) (string, error) {
	return "id-1", nil
}

func (f *fakeUsers) Get(ctx context.Context, id string) (store.User, error) {
	if u, ok := f.users[id]; ok {
		return u, nil
	}
	return store.User{}, store.ErrNotFound
}

func newTestRouter() (http.Handler, *fakeProvider, *auth.Sessions) {
	p := &fakeProvider{}
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	h := NewRouter(Deps{
		Log:            slog.New(slog.NewTextHandler(io.Discard, nil)),
		Users:          &fakeUsers{users: map[string]store.User{"id-1": {ID: "id-1", Email: "a@example.com"}}},
		Sessions:       s,
		Provider:       p,
		FrontendOrigin: "https://awards.example",
		PublicAPIURL:   "https://api.awards.example",
		CookieDomain:   ".awards.example",
	})
	return h, p, s
}

// login runs /auth/login and returns the state that it sent to WorkOS, plus the state cookie.
func login(t *testing.T, h http.Handler, returnTo string) (string, *http.Cookie) {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/auth/login?return_to="+url.QueryEscape(returnTo), nil))
	if rec.Code != http.StatusFound {
		t.Fatalf("login status = %d, want 302", rec.Code)
	}
	location, _ := url.Parse(rec.Header().Get("Location"))
	return location.Query().Get("state"), rec.Result().Cookies()[0]
}

func callback(h http.Handler, query string, c *http.Cookie) *httptest.ResponseRecorder {
	req := httptest.NewRequest("GET", "/auth/callback?"+query, nil)
	req.AddCookie(c)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func sessionCookie(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == auth.SessionCookie && c.MaxAge >= 0 {
			return c
		}
	}
	return nil
}

func TestCallbackSetsSessionAndReturns(t *testing.T) {
	h, _, s := newTestRouter()
	state, c := login(t, h, "https://awards.example/report/42")
	rec := callback(h, "code=abc&state="+state, c)

	if got := rec.Header().Get("Location"); rec.Code != http.StatusFound || got != "https://awards.example/report/42" {
		t.Fatalf("callback = %d to %q, want 302 to the report", rec.Code, got)
	}
	session := sessionCookie(rec)
	if session == nil || !session.HttpOnly || !session.Secure || session.SameSite != http.SameSiteLaxMode ||
		session.Domain != "awards.example" {
		t.Fatalf("session cookie = %+v, want HttpOnly, Secure, Lax, whole domain", session)
	}
	if id, err := s.Verify(session.Value); err != nil || id != "id-1" {
		t.Fatalf("session holds %q, %v; want id-1", id, err)
	}
}

func TestCallbackRejectsForgedState(t *testing.T) {
	h, p, _ := newTestRouter()
	_, c := login(t, h, "")
	rec := callback(h, "code=abc&state=forged", c)
	if rec.Code != http.StatusBadRequest || p.called || sessionCookie(rec) != nil {
		t.Fatalf("forged state: status %d, WorkOS called %v; want 400 and no call", rec.Code, p.called)
	}
}

func TestLoginBlocksOpenRedirect(t *testing.T) {
	h, _, _ := newTestRouter()
	state, c := login(t, h, "https://evil.example/steal")
	rec := callback(h, "code=abc&state="+state, c)
	if got := rec.Header().Get("Location"); got != "https://awards.example" {
		t.Fatalf("redirect = %q, want the frontend", got)
	}
}

func TestMeNeedsValidSession(t *testing.T) {
	h, _, s := newTestRouter()
	good, _ := s.Sign("id-1")
	for _, tc := range []struct {
		name, cookie string
		want         int
	}{
		{"no cookie", "", http.StatusUnauthorized},
		{"tampered", good + "x", http.StatusUnauthorized},
		{"valid", good, http.StatusOK},
	} {
		req := httptest.NewRequest("GET", "/v1/me", nil)
		if tc.cookie != "" {
			req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: tc.cookie})
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Errorf("%s: status %d, want %d", tc.name, rec.Code, tc.want)
		}
	}
}

func cookieNamed(rec *httptest.ResponseRecorder, name string) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == name {
			return c
		}
	}
	return nil
}

func TestCallbackKeepsWorkOSSession(t *testing.T) {
	h, _, _ := newTestRouter()
	state, c := login(t, h, "")
	rec := callback(h, "code=abc&state="+state, c)
	got := cookieNamed(rec, providerCookie)
	if got == nil || got.Value != "session_01" || !got.HttpOnly || got.MaxAge < 0 {
		t.Fatalf("WorkOS session cookie = %+v, want session_01, HttpOnly", got)
	}
}

func TestLogoutEndsTheWorkOSSessionToo(t *testing.T) {
	h, _, _ := newTestRouter()
	req := httptest.NewRequest("POST", "/auth/logout", nil)
	req.AddCookie(&http.Cookie{Name: providerCookie, Value: "session_01"})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	var body struct{ LogoutURL string }
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("logout = %d, %v; want 200 with JSON", rec.Code, err)
	}
	want := "https://auth.example/logout?session_id=session_01&return_to=" + url.QueryEscape("https://awards.example")
	if body.LogoutURL != want {
		t.Errorf("logoutUrl = %q, want %q", body.LogoutURL, want)
	}
	for _, name := range []string{auth.SessionCookie, providerCookie} {
		if c := cookieNamed(rec, name); c == nil || c.MaxAge >= 0 {
			t.Errorf("cookie %s = %+v, want it deleted", name, c)
		}
	}
}

func TestLogoutWithoutWorkOSSessionJustClearsCookies(t *testing.T) {
	h, _, _ := newTestRouter()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/auth/logout", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("logout = %d, want 204", rec.Code)
	}
}
