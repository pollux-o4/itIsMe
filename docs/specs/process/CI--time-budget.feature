# Contract for the CI time budget: warn past 2 minutes, stop the longest chain at 5. Scenario IDs are referenced from test titles.
Feature: A CI run that stays within its time budget
  The checks run side by side, every job is bounded, and splitting the browser tests loses none of them.

  Background:
    Given the deploy workflow in .github/workflows/deploy.yml

  # CI-001
  Scenario: Checks run side by side
    When a run starts
    Then verify and every e2e group start without waiting for each other
    And deploy waits for all of them

  # CI-002
  Scenario: The longest chain of jobs is stopped within 5 minutes
    Then every job has a timeout
    And the timeouts along the longest needs chain of verify or e2e, then deploy, sum to at most 5 minutes

  # CI-003
  Scenario: A run over 2 minutes warns but does not fail
    When the run takes longer than WARN_SECONDS "120"
    Then the budget job reports a warning
    And the warning does not fail the run or block deploy

  # CI-004
  Scenario: Splitting loses no test
    Then every Playwright project runs in exactly one group
    Or every shard 1..n of one group set runs it, with no shard missing or repeated
    And every project named in a group exists in playwright.config.ts

  # CI-005
  Scenario: No check waits for a browser download
    Then the e2e groups run in the Playwright image, browsers and fonts included
    And the image version equals the installed @playwright/test version
