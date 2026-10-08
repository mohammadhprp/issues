package db_test

import (
	"fmt"
	"testing"

	dbmigrations "github.com/mohammadhprp/issues/db"
	"github.com/mohammadhprp/issues/internal/db"
)

func TestDebugSplit(t *testing.T) {
	raw, err := dbmigrations.FS.ReadFile("migrations/0001_init.sql")
	if err != nil {
		t.Fatal(err)
	}
	stmts := db.SplitSQL(string(raw))
	t.Logf("statements: %d", len(stmts))
	for i, s := range stmts {
		one := s
		if idx := indexOfNewline(one); idx >= 0 {
			one = one[:idx]
		}
		if len(one) > 90 {
			one = one[:90]
		}
		fmt.Printf("[%03d] %s\n", i, one)
	}
}

func indexOfNewline(s string) int {
	for i := 0; i < len(s); i++ {
		if s[i] == '\n' {
			return i
		}
	}
	return -1
}
