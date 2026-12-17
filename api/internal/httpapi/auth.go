package httpapi

import (
	"context"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"

	"github.com/dev-en-m/group-chat-awards/api/internal/store"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
)

const stateCookie = "awards_auth_state"

type UserStore interface {
	Upsert(ctx context.Context, workosUserID, email string) (string, error)
	Get(ctx context.Context, id string) (store.User, error)
}

type authHandlers struct {
	Deps
	secure bool // true with https on the server, false with http on your Mac
}

// login keeps a random state in a short cookie, then sends the user to WorkOS.
func (h *authHandlers) login(w http.ResponseWriter, r *http.Request) {
	state := randomHex(32)
	returnTo := base64.RawURLEncoding.EncodeToString([]byte(h.safeReturnTo(r.URL.Query().Get("return_to"))))
	http.SetCookie(w, &http.Cookie{Name: stateCookie, Value: state + "." + returnTo, Path: "/auth",
		MaxAge: 600, HttpOnly: true, Secure: h.secure, SameSite: http.SameSiteLaxMode})
	http.Redirect(w, r, h.Provider.AuthorizationURL(state, h.PublicAPIURL+"/auth/callback"), http.StatusFound)
}

// callback checks the state, trades the code for the user, and sets our session cookie.
func (h *authHandlers) callback(w http.ResponseWriter, r *http.Request) {
	c, err := r.Cookie(stateCookie)
	http.SetCookie(w, &http.Cookie{Name: stateCookie, Path: "/auth", MaxAge: -1}) // each state works once
	if err != nil {
		http.Error(w, "Sign-in took too long. Please try again.", http.StatusBadRequest)
		return
	}
	state, encodedReturnTo, _ := strings.Cut(c.Value, ".")
	got, code := r.URL.Query().Get("state"), r.URL.Query().Get("code")
	if got == "" || code == "" || subtle.ConstantTimeCompare([]byte(got), []byte(state)) != 1 {
		http.Error(w, "Sign-in check failed. Please try again.", http.StatusBadRequest)
		return
	}
	identity, err := h.Provider.Authenticate(r.Context(), code)
	if err != nil {
		h.Log.Error("workos authenticate", "error", err)
		http.Error(w, "Sign-in failed. Please try again.", http.StatusBadGateway)
		return
	}
	userID, err := h.Users.Upsert(r.Context(), identity.WorkOSUserID, identity.Email)
	if err != nil {
		h.Log.Error("upsert user", "error", err)
		http.Error(w, "Sign-in failed. Please try again.", http.StatusInternalServerError)
		return
	}
	value, expires := h.Sessions.Sign(userID)
	http.SetCookie(w, &http.Cookie{Name: auth.SessionCookie, Value: value, Path: "/", Domain: h.CookieDomain,
		Expires: expires, HttpOnly: true, Secure: h.secure, SameSite: http.SameSiteLaxMode})
	returnTo, _ := base64.RawURLEncoding.DecodeString(encodedReturnTo)
	http.Redirect(w, r, h.safeReturnTo(string(returnTo)), http.StatusFound)
}

func (h *authHandlers) logout(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{Name: auth.SessionCookie, Path: "/", Domain: h.CookieDomain,
		MaxAge: -1, HttpOnly: true, Secure: h.secure, SameSite: http.SameSiteLaxMode})
	w.WriteHeader(http.StatusNoContent)
}

type userIDKey struct{}

// requireUser lets a request through only with a valid session cookie.
func (h *authHandlers) requireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(auth.SessionCookie)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "not signed in")
			return
		}
		userID, err := h.Sessions.Verify(c.Value)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "not signed in")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userIDKey{}, userID)))
	})
}

func userIDFrom(ctx context.Context) string {
	id, _ := ctx.Value(userIDKey{}).(string)
	return id
}

func (h *authHandlers) me(w http.ResponseWriter, r *http.Request) {
	user, err := h.Users.Get(r.Context(), userIDFrom(r.Context()))
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusUnauthorized, "not signed in")
		return
	}
	if err != nil {
		h.Log.Error("get user", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusOK, user)
}
