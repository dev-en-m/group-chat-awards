// Package auth handles sign-in with WorkOS and our own session cookie.
package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strconv"
	"strings"
	"time"
)

const (
	SessionCookie = "awards_session"
	sessionLength = 30 * 24 * time.Hour
)

var ErrInvalidSession = errors.New("invalid session")

// Sessions signs and checks the cookie value "<user id>.<expiry>.<signature>".
// There is no sessions table: only our server knows the secret, so only it can make a valid signature.
type Sessions struct {
	secret []byte
	now    func() time.Time // tests replace this
}

func NewSessions(secret string) *Sessions {
	return &Sessions{secret: []byte(secret), now: time.Now}
}

func (s *Sessions) Sign(userID string) (value string, expires time.Time) {
	expires = s.now().Add(sessionLength)
	payload := userID + "." + strconv.FormatInt(expires.Unix(), 10)
	return payload + "." + s.mac(payload), expires
}

func (s *Sessions) Verify(value string) (userID string, err error) {
	i := strings.LastIndex(value, ".")
	if i < 0 {
		return "", ErrInvalidSession
	}
	payload, signature := value[:i], value[i+1:]
	if !hmac.Equal([]byte(signature), []byte(s.mac(payload))) {
		return "", ErrInvalidSession
	}
	userID, expiry, ok := strings.Cut(payload, ".")
	unix, err := strconv.ParseInt(expiry, 10, 64)
	if !ok || err != nil || s.now().Unix() > unix {
		return "", ErrInvalidSession
	}
	return userID, nil
}

func (s *Sessions) mac(payload string) string {
	m := hmac.New(sha256.New, s.secret)
	m.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}
