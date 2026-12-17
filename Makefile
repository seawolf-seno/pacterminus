# `make test` plays the quest and the exam through, checks every picture and the exam site;
# `make pkg` builds the Arch package; `make art` renders the pictures to art-out/.
test:
	node test/playthrough.mjs
	node test/exam.mjs
	node test/art.mjs
	node test/shell.mjs
	node test/hints.mjs
	node test/site.mjs
	node test/results.mjs
	node test/mastery.mjs

art:
	node tools/render-art.mjs art-out

pkg: test
	rm -rf build && mkdir build
	cp PKGBUILD omaterminus.py web/* data/* tools/grade.mjs build/
	cd build && makepkg -fd && mv *.pkg.tar.zst ..

.PHONY: test pkg art
