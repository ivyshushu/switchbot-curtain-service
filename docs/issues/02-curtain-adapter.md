# 02 — `CurtainAdapter` interface + BLE implementation

## What to build

Define the `CurtainAdapter` interface, implement `MockCurtainAdapter` for tests, and implement the real `SwitchBotCurtainAdapter` that wraps `node-switchbot` / `@abandonware/noble`. Include retry logic and BLE failure handling.

```ts
interface CurtainAdapter {
  send(mac: string, command: 'open' | 'close'): Promise<void>;
}
```

Retry policy: 3 attempts, 5-second backoff. On total failure: throw so the caller can post a Discord alert.

## Acceptance criteria

- [ ] `CurtainAdapter` interface exported from `src/switchbot.ts`
- [ ] `MockCurtainAdapter` records calls (mac, command) and can be configured to fail
- [ ] `SwitchBotCurtainAdapter` retries up to 3 times with 5s backoff before throwing
- [ ] Test: mock records correct MAC and command on success
- [ ] Test: failing mock triggers exactly 3 attempts with correct delays

## Blocked by

None — can start immediately.
