# Contract for the 16:9 deck (ADR-0002). Scenario IDs are referenced from test titles.
Feature: Turning 16:9 sheets like paper
  On a landscape screen with sheets chosen, the page always rests on one sheet and each input turns exactly one page.

  Background:
    Given a landscape window showing the 16:9 deck
    And the reader rests on a sheet

  # DECK-001
  Scenario: One input turns exactly one page
    When the reader presses PageDown, ArrowDown or Space, or scrolls one wheel gesture down
    Then the next sheet rests under the masthead
    And PageUp, ArrowUp or Shift+Space turns back exactly one sheet

  # DECK-002
  Scenario: A page folds from its corner over a still page
    When a page turns forward
    Then its bottom-right corner curls over along a moving fold, showing the page's back and shadows
    And the leaf lifts about its left edge, which never moves
    And the sheet beneath never moves
    And the leaf fades out as it stands edge-on instead of vanishing at full strength

  # DECK-003
  Scenario: A turn stays inside the 120 fps budget
    When a page turns
    Then only transform and opacity animate
    And starting the turn reads layout before any DOM write

  # DECK-004
  Scenario: Every sheet rests on one desk
    Given a window wider or taller than 16:9
    Then the strip beside or below each sheet is the same desk colour in every chapter and theme

  # DECK-005
  Scenario: Reduced motion turns at once
    Given the reader prefers reduced motion
    When a page turns
    Then the next sheet shows at once without a leaf

  # DECK-006
  Scenario: A contents jump lands at once
    When the reader picks a chapter from the contents
    Then the deck lands on that sheet without passing through the sheets between
