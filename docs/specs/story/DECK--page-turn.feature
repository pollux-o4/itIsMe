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
    And a swipe or trackpad gesture sideways turns like one up or down: towards the left, or up, is forward

  # DECK-010
  Scenario: The masthead shows where the reader is and turns pages
    When the deck is on screen
    Then the masthead shows the sheet number and how many there are, with a button to turn each way
    And a button that has no page to turn to is disabled, at the first and the last sheet
    And the pager is hidden while the story flows, on paper and without script

  # DECK-011
  Scenario: Home and End go to the ends of the deck
    When the reader presses End
    Then the last sheet shows at once
    And Home shows the first sheet at once

  # DECK-012
  Scenario: The browser's find reaches every sheet
    Given text that is on a sheet off stage
    When the browser finds it
    Then the sheet holding it goes on stage

  # DECK-013
  Scenario: Only the sheets about to be read are paid for
    When the deck opens
    Then only pictures of the sheet shown and its neighbours load, and sheets off stage are not laid out
    And a neighbour's pictures are loaded before the reader turns to it

  # DECK-014
  Scenario: A point's picture is the largest thing on its sheet
    Given a sheet with one claim and the picture that proves it
    Then the picture grows until it meets its column, the height left to it, or its text cap
    And the text cap keeps its largest text under the claim's headline and the picture within its own pixels

  # DECK-002
  Scenario: A page folds from its corner over a still page
    When a page turns forward
    Then its bottom-right corner curls over along a moving fold, showing the page's back and shadows
    And only the fold moves it, so one page reads as one sheet
    And every part of the leaf is at the same moment in every frame, so nothing of the old page shows beyond the fold
    And the leaf is drawn over its own page before the next sheet moves in beneath it, so the next page never flashes
    And the sheet beneath never moves
    And the turned page fades as it settles past the spine instead of vanishing at full strength

  # DECK-003
  Scenario: A turn stays inside the 120 fps budget
    When a page turns
    Then only transform and opacity animate, and the clip of the flat page, which itself never moves
    And lifting the page into a leaf keeps it in place, on its pixels and flat, so it neither shifts, blurs nor replays its animations
    And starting the turn reads layout before any DOM write

  # DECK-004
  Scenario: Every sheet rests on one desk
    Given a window wider or taller than 16:9
    Then the strip beside or below each sheet is the same desk colour in every chapter
    And the masthead lies on that same desk
    And the desk stays light on a device set to dark

  # DECK-005
  Scenario: Reduced motion turns at once
    Given the reader prefers reduced motion
    When a page turns
    Then the next sheet shows at once without a leaf

  # DECK-006
  Scenario: A contents jump lands at once
    When the reader picks a chapter from the contents
    Then the deck lands on that sheet without passing through the sheets between

  # DECK-007
  Scenario: The chrome keeps one tone through the whole deck
    When pages turn from the first sheet to the last
    Then the masthead never changes colour

  # DECK-008
  Scenario: A 16:9 sheet never scrolls, even with its details open
    Given a case sheet whose details are opened
    Then the details cover the sheet within its 16:9 canvas
    And the sheet does not scroll and the document keeps its length
    And the next wheel gesture turns the page

  # DECK-009
  Scenario: The deck is a stage, so nothing ever scrolls
    Given the 16:9 view
    When the reader turns pages with keys, the wheel or contents links
    Then the document never scrolls and is exactly one screen tall
    And exactly one sheet is on stage, the rest are hidden in the same place

  # DECK-015
  Scenario: Resizing between scrolling and the deck keeps the reader's place
    Given the reader is part way through the story in a small window
    When the window grows until the deck shows
    Then the sheet being read is on stage
    And shrinking the window again scrolls to that sheet
