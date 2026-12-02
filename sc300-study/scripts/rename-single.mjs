// dist-single/index.html → dist-single/sc300-study.html
import { renameSync } from 'node:fs';
renameSync(new URL('../dist-single/index.html', import.meta.url), new URL('../dist-single/sc300-study.html', import.meta.url));
console.log('dist-single/sc300-study.html');
