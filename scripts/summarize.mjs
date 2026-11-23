// 마지막 실행 결과(reports/results.json)에서
// 테스트별 Console 오류와 실패한 Network 요청을 모아 보여 준다.
import { readFileSync } from 'node:fs';

const report = JSON.parse(readFileSync('reports/results.json', 'utf8'));

const readAttachment = (result, name) => {
  const found = result.attachments.find((a) => a.name === name);
  return found?.body ? Buffer.from(found.body, 'base64').toString() : '(기록 없음)';
};

const indent = (text) => text.split('\n').map((line) => `    ${line}`).join('\n');

const walk = (suite, titles) => {
  for (const child of suite.suites ?? []) walk(child, [...titles, child.title]);
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests) {
      const result = t.results.at(-1);
      if (!result) continue;
      console.log(`\n■ ${[...titles, spec.title].join(' › ')}`);
      console.log(`  Console 오류:\n${indent(readAttachment(result, 'console-errors'))}`);
      console.log(`  실패한 요청:\n${indent(readAttachment(result, 'failed-requests'))}`);
    }
  }
};

for (const suite of report.suites) walk(suite, [suite.title]);
