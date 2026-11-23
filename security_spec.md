# Security Specification for Smart Door IoT System

## 1. Data Invariants
1. A DoorState update must contain valid status ('LOCKED' or 'UNLOCKED') and valid action ('LOCK' or 'UNLOCK').
2. ActivityLog entries are immutable audit trail records; once written, they cannot be modified or deleted.
3. User documents store authorization roles ('admin' or 'user'). Only administrators or system bootstrapping can modify roles and manage user accounts.
4. Users can only view their own activity logs, while administrators have visibility into system-wide activity logs.
5. Sudo/Admin operations (creating users, resetting passwords, deleting users) must be tracked in the activity logs.

## 2. Dirty Dozen Payloads & Mitigation Plan
1. **Ghost Field Injection**: Adding `isSuperAdmin: true` to `/users/{userId}`. *Mitigation: `data.keys().hasOnly(...)` ensures only declared blueprint fields are accepted.*
2. **Door Lock Spoofing with Junk State**: Submitting `status: 'EXPLODED'`. *Mitigation: Enforced enum check `incoming().status in ['LOCKED', 'UNLOCKED']`.*
3. **Audit Log Tampering / Deletion**: An attacker or rogue user attempts to `delete` an entry in `/activity_logs/{logId}`. *Mitigation: `allow delete: if false;` on activity logs.*
4. **Log Modification**: An attacker attempts to `update` an existing log message. *Mitigation: `allow update: if false;` on activity logs.*
5. **Denial of Wallet Document ID Injection**: An attacker attempts to write to a 10KB string ID. *Mitigation: `isValidId(id)` constraint on all document IDs.*
6. **Payload Oversize String Poisoning**: An attacker sends a 5MB string for `details` in logs. *Mitigation: String length capped at 500 characters.*
7. **Cross-Tenant Impersonation in Logs**: Submitting an actorName of 1000 characters. *Mitigation: Strict string size limit `incoming().actorName.size() <= 100`.*
8. **Negative Battery / Impossible Sensor Telemetry**: ESP32 sending invalid non-numeric or out-of-range battery data. *Mitigation: Schema enforces batteryLevel type and bounds.*
9. **Role Escalation During Self Update**: User changes their own role from 'user' to 'admin'. *Mitigation: Rule prevents modifying `role` field on user update.*
10. **Blanket Query Scraping**: Unauthorized client attempts to run an unrestricted list query. *Mitigation: Rules restrict listing to authenticated users and scoped by userId/actorId.*
11. **Account Deletion by Standard User**: Standard user attempts to delete another user document. *Mitigation: Enforce admin verification on user delete.*
12. **Unverified / Empty Actor Writes**: Attempting to write an activity log without actor name or timestamp. *Mitigation: Blueprint required fields `['action', 'actorName', 'actorRole', 'details', 'timestamp']`.*
