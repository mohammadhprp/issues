package issue

import "time"

// positionGap is the spacing used when appending or renormalizing board positions.
const positionGap = 1000.0

// ComputePosition returns the board position for an issue inserted into a slot.
//
// before is the position of the issue immediately above the target slot (lower
// position); after is the issue immediately below it (higher position). When
// neither neighbour is supplied the issue is appended after maxPos, which is the
// current maximum position in the target column.
func ComputePosition(before, after *float64, maxPos float64) float64 {
	switch {
	case before != nil && after != nil:
		return (*before + *after) / 2
	case before != nil:
		return *before + positionGap
	case after != nil:
		return *after - positionGap
	default:
		return maxPos + positionGap
	}
}

// Midpoint returns the arithmetic midpoint of two adjacent positions.
func Midpoint(prev, next float64) float64 { return (prev + next) / 2 }

// NeedsRenormalize reports whether a computed midpoint collides with (or crosses)
// a neighbour, meaning the column must be resequenced before insertion.
func NeedsRenormalize(prev, next, mid float64) bool {
	return mid <= prev || mid >= next
}

// Renormalize returns evenly spaced positions for n issues, preserving order.
func Renormalize(n int) []float64 {
	out := make([]float64, n)
	for i := range out {
		out[i] = positionGap * float64(i+1)
	}
	return out
}

// CompletedAtFor applies the board completion rule: entering a terminal status
// stamps completed_at once; leaving a terminal status clears it. The existing
// timestamp is preserved when already set.
func CompletedAtFor(targetIsTerminal bool, current *time.Time, now time.Time) *time.Time {
	if !targetIsTerminal {
		return nil
	}
	if current != nil {
		return current
	}
	t := now.UTC()
	return &t
}
