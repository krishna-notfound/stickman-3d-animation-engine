# Publishing to npm

For the maintainer. A version that is published cannot be changed any more, only followed by a new one.

**Once:** make an account on npmjs.com, switch on two-factor login, then `npm login` in this folder.

**Every time**

1. `npm run check` and `npm test`: all green. The test `package` builds the package and loads it as a stranger would.
2. A new number: `npm version patch` for a repair, `minor` for something new, `major` when old code of users would break. It makes a commit and a tag.
3. `npm publish --dry-run` shows what would be sent: about 400 files, 1 MB, only `dist`, `README.md`, `LICENSE`, `package.json`.
4. `npm publish`. It builds by itself and asks for the code of the two-factor login.
5. `git push --follow-tags`.
6. Try it in an empty folder: `npm install stickman-3d-animation-engine three react @react-three/fiber`.

**A mistake is out?** Publish a repaired version at once and mark the bad one: `npm deprecate stickman-3d-animation-engine@0.4.0 "use 0.4.1"`.
