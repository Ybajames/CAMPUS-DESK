# Campus Desk Safety and Security Addendum

## Scope

This addendum describes the code at the checked-out `main` revision and the
tests in `tests/test_workflow.py`. Campus Desk is a single-computer prototype:
the server binds to loopback, user identities are selected demo identities
rather than authenticated accounts, and tickets are stored in a local JSON
file. The README explicitly says not to use it for real campus accounts,
sensitive data, or internet deployment.

## Misuse Cases, Requirements, Controls, and Tests

| ID | Misuse case or hazard | Security/safety requirement | Existing controls | Relevant tests / gaps |
|---|---|---|---|---|
| S1 | A user changes `X-Demo-User` to act as another demo role or access another user's tickets. | Treat the selected role as demo-only. Before real use, require authenticated identity and enforce authorization on every read and change. | `server.py` rejects unknown demo IDs, filters visible tickets by role/ownership, and checks roles for actions. The README warns identities are not authentication. | `test_reject_unauthorized_and_invalid_actions`, `test_visibility_and_note_privacy`, `test_unauthorized_cancel`. **Gap:** the header is not proof of identity. |
| S2 | Private coordinator notes or tickets are disclosed to requesters or technicians. | Return only records and note types appropriate for the user's role. | `visible()` filters tickets; `project()` removes all notes for requesters and limits technicians to work notes. | `test_visibility_and_note_privacy`. |
| S3 | Missing, malformed, or oversized input creates invalid data or disrupts the service. | Validate required fields, allowed values, and request size; reject invalid input without accepting the action. | `required()` trims and bounds text; `choice()` restricts categories and priorities; POST bodies are limited to 20,000 bytes and must decode to a JSON object. | `test_missing_title`, `test_reject_unauthorized_and_invalid_actions`. **Gap:** add tests for maximum lengths, malformed JSON, and the request-size limit. |

## Operational Safety Rules

- Use only sample/demo data. The demo identity selector is not login or
  authentication, and a client can choose a different demo identity.
- Keep `data/tickets.json` private and backed up if demo records matter; it is
  local plaintext JSON, not encrypted storage.
- Before launch, upgrade security by adding real user logins, encrypted
  storage, and secure hosting, then review all permission and privacy rules
  again.

## Test Evidence and Remaining Work

The automated tests currently check backend logic using temporary files. They
do not open a real browser or test a live website.

**Already tested:** ticket status updates, user role permissions, private note
visibility, saving data, blocking invalid actions and unauthorized
cancellations, and rejecting requests with missing titles.

**Still needs testing:** add automated tests for the security gaps listed
above before treating those protections as verified.

**Out of scope:** scheduling tests are not needed yet because the app does not
support scheduling.
