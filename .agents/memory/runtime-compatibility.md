---
name: Runtime compatibility
description: Why this import runs on .NET 9 rather than .NET 10
---

Use .NET 9 with the imported EF Core 9 dependencies until a coordinated upgrade is verified.

**Why:** The .NET 10 compiler selected span-based collection operations that EF Core 9 could not evaluate, causing photographer discovery to return HTTP 500 even though compilation and the health check passed.

**How to apply:** When upgrading .NET or EF Core, test the public photographer listing and detail queries, not just startup and compilation.
