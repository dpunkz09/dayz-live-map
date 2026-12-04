import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portConfig } from '../scripts/port-config.mjs';
test('default port and local origin', () => assert.deepEqual(portConfig({}), {port:'3000',localOrigin:'http://127.0.0.1:3000',appOrigin:'http://127.0.0.1:3000'}));
test('custom port changes default browser origin', () => assert.deepEqual(portConfig({PORT:'8080'}), {port:'8080',localOrigin:'http://127.0.0.1:8080',appOrigin:'http://127.0.0.1:8080'}));
test('explicit proxy origin is preserved', () => assert.equal(portConfig({PORT:'8080',APP_ORIGIN:'https://map.example.org'}).appOrigin,'https://map.example.org'));
test('valid port boundaries', () => {for (const p of ['1','65535',' 8080 ']) assert.equal(portConfig({PORT:p}).port,p.trim());});
test('invalid ports are rejected', () => {for (const p of ['','0','65536','-1','1.5','abc','3000abc','1e3']) assert.throws(()=>portConfig({PORT:p}), /PORT must/);});
