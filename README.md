# Websites

This branch holds websites. It is separate from the podcast production system, which stays on its own branch.

| Folder | What it is |
|---|---|
| [`phemelo-tamasiga/v3`](phemelo-tamasiga/v3) | Personal website of Phemelo Tamasiga, version 3, the conductor (current). [What it is and how to edit it](phemelo-tamasiga/v3/README.md) |
| [`phemelo-tamasiga/v2`](phemelo-tamasiga/v2) | Version 2, the line. [What it is and how to edit it](phemelo-tamasiga/v2/README.md) |
| [`phemelo-tamasiga/v1`](phemelo-tamasiga/v1) | Version 1, the engraving. [What it is and how to edit it](phemelo-tamasiga/v1/README.md) |
| [`phemelo-tamasiga/versions`](phemelo-tamasiga/versions) | A page with all versions side by side. Version 3 does not link to it |

## Online

GitHub Pages serves this branch (Settings, Pages: branch `website`, folder `/ (root)`). Whatever is pushed here is public about a minute later.

- Version 3: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v3/
- Shorter addresses that open version 3: https://lascar-code.github.io/CRETEGI/ and https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/
- All versions side by side: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/versions/

## Add a version

Copy the newest folder, for example `v3` to `v4`, and work on the copy. Then add a block for it at the top of `phemelo-tamasiga/versions/index.html`, and change `v3` to `v4` in the two `index.html` files that forward to the current version. Earlier versions stay as they are and keep their addresses.
