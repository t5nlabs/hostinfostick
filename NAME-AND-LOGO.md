# T5N Labs name, logo and characters

The characters are Ampelia, Rackford and Flickett: their names, pictures, 3D models and voices. In this notice, "logo" also means the characters.

**You must not sell anything that has the T5N Labs name, logo or characters.** This includes boards with this firmware, copies of the firmware, and products that are made from it.

The MIT licence in `LICENSE` applies to the code. It does not apply to the T5N Labs name, logo and characters. Copyright (c) 2026 T5N Labs. All rights reserved.

## Permitted

- Install and use the firmware with the name and logo, also in a company.
- Copy and share the unchanged firmware and source with the name and logo, if you do not ask for money.
- Use, change and sell the code, if you first remove the name and logo.

## Before you sell

Remove the T5N Labs name and logo from the product, its package and its advertisements:

- Replace the logo in `firmware/hostinfostick/logo.h`. `tools/make-logo.py` makes a new file from your picture.
- Change the USB manufacturer name `T5N Labs` and the drive vendor name in `firmware/hostinfostick/hostinfostick.ino`.
- Replace the logo in `installer/brand/`, and the name in `installer/index.html`.
- Remove the files of the character (`ampelia-*`, `character.css` and `character.js`) from `installer/brand/`, and its part (`<aside class="character">`) from `installer/index.html`.
- Change the text "Made by T5N Labs" in `drive/README.txt`. Then run `tools/make-drive.py`, and compile the firmware again.

One exception: the MIT licence tells you to keep the copyright line and the licence text of `LICENSE` with the code. Keep them there, but do not use the name in a different place.

## If you publish a changed version at no cost

- Replace the logo and the names, as in the list above.
- You can say that your version is made from Host Info Stick by T5N Labs.
- Do not tell people that T5N Labs made, tested or approved your version.

You can keep a private changed version as it is.
