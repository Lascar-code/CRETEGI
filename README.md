# Websites

This branch holds websites. It is separate from the podcast production system, which stays on its own branch.

| Folder | What it is |
|---|---|
| [`phemelo-tamasiga`](phemelo-tamasiga) | Personal website of Phemelo Tamasiga. Its first page lets you choose a version |
| [`phemelo-tamasiga/v3`](phemelo-tamasiga/v3) | Version 3, the conductor (current). [What it is and how to edit it](phemelo-tamasiga/v3/README.md) |
| [`phemelo-tamasiga/v2`](phemelo-tamasiga/v2) | Version 2, the line. [What it is and how to edit it](phemelo-tamasiga/v2/README.md) |
| [`phemelo-tamasiga/v1`](phemelo-tamasiga/v1) | Version 1, the engraving. [What it is and how to edit it](phemelo-tamasiga/v1/README.md) |

## Put it online

On github.com, open this repository and go to Settings, then Pages. Under "Build and deployment" choose "Deploy from a branch", pick the branch `website` and the folder `/ (root)`, and save. A minute or two later the versions are here:

- Choose a version: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/
- Version 3: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v3/
- Version 2: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v2/
- Version 1: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v1/

## Add a version

Copy the newest folder, for example `v3` to `v4`, and work on the copy. Then add a block for it at the top of `phemelo-tamasiga/index.html`. Earlier versions stay as they are and keep their addresses.
