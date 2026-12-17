package auth

import (
	"context"
	"errors"

	"github.com/workos/workos-go/v10"
)

// Identity is what we keep from WorkOS: nothing more than the id and the email.
type Identity struct {
	WorkOSUserID string
	Email        string
}

// Provider is the part of WorkOS that we use. Tests swap in a fake.
type Provider interface {
	AuthorizationURL(state, redirectURI string) string
	Authenticate(ctx context.Context, code string) (Identity, error)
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
	return Identity{WorkOSUserID: res.User.ID, Email: res.User.Email}, nil
}
