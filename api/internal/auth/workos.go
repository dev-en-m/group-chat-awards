package auth

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"

	"github.com/workos/workos-go/v10"
)

// Identity is what we keep from WorkOS: the user id, the email, and the id of the WorkOS session.
// The session id is needed only at sign-out, to end the session at WorkOS too.
type Identity struct {
	WorkOSUserID string
	Email        string
	SessionID    string
}

// Provider is the part of WorkOS that we use. Tests swap in a fake.
type Provider interface {
	AuthorizationURL(state, redirectURI string) string
	Authenticate(ctx context.Context, code string) (Identity, error)
	LogoutURL(sessionID, returnTo string) string
}

type WorkOS struct{ client *workos.Client }

func NewWorkOS(apiKey, clientID string) *WorkOS {
	return &WorkOS{client: workos.NewClient(apiKey, workos.WithClientID(clientID))}
}

func (w *WorkOS) AuthorizationURL(state, redirectURI string) string {
	return w.client.UserManagement().GetAuthorizationURL(&workos.UserManagementGetAuthorizationURLParams{
		Provider:    workos.Ptr(workos.UserManagementAuthenticationProviderAuthkit),
		RedirectURI: redirectURI,
		State:       workos.String(state),
	})
}

func (w *WorkOS) Authenticate(ctx context.Context, code string) (Identity, error) {
	res, err := w.client.UserManagement().AuthenticateWithCode(ctx,
		&workos.UserManagementAuthenticateWithCodeParams{Code: code})
	if err != nil {
		return Identity{}, err
	}
	if res.User == nil {
		return Identity{}, errors.New("workos: no user in response")
	}
	return Identity{WorkOSUserID: res.User.ID, Email: res.User.Email, SessionID: sessionIDFromToken(res.AccessToken)}, nil
}

// LogoutURL is the WorkOS address that ends the session at WorkOS, then sends the browser to returnTo.
func (w *WorkOS) LogoutURL(sessionID, returnTo string) string {
	return w.client.UserManagement().GetLogoutURL(&workos.UserManagementGetLogoutURLParams{
		SessionID: sessionID,
		ReturnTo:  workos.String(returnTo),
	})
}

// sessionIDFromToken reads the "sid" claim of the access token. The token comes straight from WorkOS
// over https, so we only read it here. We do not use it to trust anyone.
func sessionIDFromToken(token string) string {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return ""
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return ""
	}
	var claims struct {
		SID string `json:"sid"`
	}
	if json.Unmarshal(payload, &claims) != nil {
		return ""
	}
	return claims.SID
}
