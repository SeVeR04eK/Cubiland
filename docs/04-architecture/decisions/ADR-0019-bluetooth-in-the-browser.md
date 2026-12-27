# ADR-0019: Connecting Timers and Cubes in the Browser

- **Status:** Accepted
- **Date:** 2026-12-27
- **Scope:** Timers and smart cubes with Bluetooth

## Context

Some cubers have a timer or a cube that reports what it does with Bluetooth. The makers publish no description of the messages; what is known was found out by other cubers. The messages of most cubes are encrypted with a key that follows from their Bluetooth address, which browsers do not tell to websites.

## Decision

The **website** connects with the device itself, with the Web Bluetooth API and the library `gan-web-bluetooth` (MIT license). It knows the timers and cubes of GAN and some cubes that work the same way.

- Only `features/solving/lib/bluetooth.ts` uses the library. The rest of the timer knows signals of its own, such as "the hands are on the timer" and "the cube was turned".
- The library is loaded when somebody opens the dialog for connecting, so nobody else pays for it.
- The turns are followed with the cube model that already draws the nets. The API gets a usual solve, with its steps and its solution.
- The user types the address of a cube once. It stays in the browser.
- `BLUETOOTH_ENABLED` switches it on, because it was built without a real device.

## Alternatives Considered

- **The Bluetooth part of cubing.js, which is there already:** not selected. It has no timers, and of the cubes of GAN it knows only the oldest.
- **Writing the protocols ourselves:** not selected, because we could check them only with every device at hand.
- **A Stackmat timer through the microphone:** not selected. It needs a cable and access to the microphone, and those timers can be used by typing the times.

## Consequences

**Benefits**

- Nothing has to be installed, and no server gets data from the device.
- Another library, or another maker's devices, change one file.

**Trade-offs**

- Only Chrome, Edge and browsers built like them can do it. Others show no button.
- The connection ends when the page is loaded again, because browsers do not let a website connect without a click.
- The last version of the library is from 2024. Newer devices may need another one.

## Related Documents

- `../../../frontend/README.md`
- `../../06-deployment/DEPLOYMENT.md`
- `../../02-requirements/BUSINESS_RULES.md`
