# How to help

Thank you for your interest. An answer can take some time.

## Report a problem

Use the "Problem" form in the issues. Tell us the firmware version (it is on the first line of the screen), the system and the steps. **Remove private data first:** computer names, addresses and serial numbers.

For a security problem, do not make an issue. See [SECURITY.md](SECURITY.md).

## Tell us about a test

A test on a different system or board is useful, also when it fails. Use the "Test result" form.

## Propose a change

1. For a new function, make an issue first. The purpose of this product is small: it shows the name and address of a computer. We say no to functions that make it large or that control the computer.
2. Change one thing in each pull request.
3. If you change `agent/` or `drive/`, run `python tools/make-drive.py` and include the new `drive.h`.
4. Compile the firmware. Say what you tested on a real board, and what you did not test.
5. Your change gets the MIT licence of this project. Send only work that you have the right to share.

## Be respectful

Be polite and stay on the subject. We remove messages that insult people, and we can block a person who continues.
