# 10 — Systemd deployment on Raspberry Pi

## What to build

Package the service as a `systemd` unit on the Raspberry Pi so it starts on boot and restarts on crash.

## Acceptance criteria

- [ ] `/etc/systemd/system/curtain-service.service` unit file exists with `Restart=always` and `EnvironmentFile=` pointing to `.env`
- [ ] `systemctl enable curtain-service` survives a reboot
- [ ] Service restarts automatically after a simulated crash (`kill -9`)
- [ ] Node.js 20 installed via NodeSource on Pi OS 64-bit
- [ ] `.env` on the Pi contains all required variables from `.env.example`
- [ ] Deployment steps documented in `docs/deploy.md`

## Blocked by

- #01 through #09 (all slices complete)

## Notes

HITL — requires physical Raspberry Pi 4/5 access. Pi built-in Bluetooth 5.0; no USB BLE dongle needed.
