package auth

import (
	"strings"
	"testing"
	"time"
)

const testSecret = "test-secret-that-is-long-enough-32b"

func TestSessionRoundTrip(t *testing.T) {
	s := NewSessions(testSecret)
	value, _ := s.Sign("user-123")
	if got, err := s.Verify(value); err != nil || got != "user-123" {
		t.Fatalf("Verify() = %q, %v; want user-123, nil", got, err)
	}
}

func TestSessionRejectsBadValues(t *testing.T) {
	s := NewSessions(testSecret)
	good, _ := s.Sign("user-123")
	past := NewSessions(testSecret)
	past.now = func() time.Time { return time.Now().Add(-31 * 24 * time.Hour) }
	expired, _ := past.Sign("user-123")
	foreign, _ := NewSessions("another-secret-that-is-long-enough").Sign("user-123")

	cases := map[string]string{
		"empty":        "",
		"no signature": "user-123.9999999999",
		"changed user": strings.Replace(good, "user-123", "user-999", 1),
		"expired":      expired,
		"other secret": foreign,
	}
	for name, value := range cases {
		if _, err := s.Verify(value); err == nil {
			t.Errorf("%s: Verify() accepted a bad session", name)
		}
	}
}
