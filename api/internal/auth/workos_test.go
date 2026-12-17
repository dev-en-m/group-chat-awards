package auth

import (
	"encoding/base64"
	"testing"
)

func token(payload string) string {
	return "header." + base64.RawURLEncoding.EncodeToString([]byte(payload)) + ".signature"
}

func TestSessionIDFromToken(t *testing.T) {
	if got := sessionIDFromToken(token(`{"sub":"user_01","sid":"session_01"}`)); got != "session_01" {
		t.Errorf("sid = %q, want session_01", got)
	}
	for name, bad := range map[string]string{"empty": "", "no dots": "abc", "not base64": "a.%%%.c", "not JSON": token("hello")} {
		if got := sessionIDFromToken(bad); got != "" {
			t.Errorf("%s: sid = %q, want empty", name, got)
		}
	}
}
