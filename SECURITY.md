# Security

## Reporting a problem

Please **don't open a public issue** for a security problem. Use GitHub's private reporting instead: the **Security** tab
of this repository, then **Report a vulnerability**. Say what you found, how to make it happen, and which version (in the
settings). This is a small volunteer project, so please allow a few days.

Only the newest release gets fixes.

## How Terra Nova protects things

- **The window** is a page served by Terra Nova itself. It answers only on this computer (127.0.0.1) and only to its own
  window, which gets in with a key that works once. Requests from other web pages are refused.
- **Links** open in your own browser, and only ordinary web addresses.
- **Updates** come from this project's releases. Only a program whose signature and checksum match the key built into
  Terra Nova is installed, and the old version comes back if the new one doesn't start.
- **Nothing else is sent anywhere.** Your board, time and notes are kept on your PC, in `%AppData%\TerraNovaBoard`.
