const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const repo = path.resolve(__dirname, '..', '..');
const bridgePath = path.join(repo, 'modules/shared/learning-network-bridge.js');
const manifestPath = path.join(repo, '_generated/learning-network/manifest.json');
const policyPath = path.join(repo, '_generated/learning-network/policy.json');
const results = [];
function check(id, description, ok, detail='') {
  results.push({ id, description, ok: !!ok, detail });
  console.log(`${id} ${ok ? 'GREEN' : 'FAIL'} ${description}${detail ? ' :: '+detail : ''}`);
}
check('T01', 'bridge module exists', fs.existsSync(bridgePath));
check('T02', 'generated manifest exists', fs.existsSync(manifestPath));
let api = null;
try { delete require.cache[require.resolve(bridgePath)]; api = require(bridgePath); } catch (_) { api = null; }
check('T03', 'bridge public API is exported', !!(api && typeof api.resolveLexeme === 'function' && typeof api.getRelationPresentation === 'function' && typeof api.canShowTranslation === 'function' && typeof api.normalizeRelation === 'function' && typeof api.loadManifest === 'function' && typeof api.loadShardForLexeme === 'function' && typeof api.getLexemeRecord === 'function'));
let unknownClosed = false;
try { unknownClosed = api.getRelationPresentation({status:'NOT_A_REAL_STATUS'}).visible === false; } catch (_) {}
check('T04', 'unknown confidence fails closed', unknownClosed);
let translationClosed = false;
try { translationClosed = api.canShowTranslation({translation_quality_status:'SOURCE_RESOLVED'}) === false && api.canShowTranslation({translation_quality_status:'EDITORIAL_VERIFIED'}) === true; } catch (_) {}
check('T05', 'translation quality gate requires EDITORIAL_VERIFIED', translationClosed);
let polyGuard = false;
try {
  const r = api.resolveLexeme({entity_id:'entity:test', lexemes:[{lexeme_id:'lex:a',entity_id:'entity:test'},{lexeme_id:'lex:b',entity_id:'entity:test'}]});
  polyGuard = r && r.status === 'AMBIGUOUS' && r.lexeme === null && Array.isArray(r.candidates) && r.candidates.length === 2;
} catch (_) {}
check('T06', 'polysemy guard refuses silent first-match', polyGuard);

let structural = 0;
try {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
  if (manifest.schema === 'tieng-trung-learning-network-manifest-v1') structural++;
  if (manifest.lexeme_count === 18141) structural++;
  if (manifest.relation_count === 89764) structural++;
  if (Array.isArray(manifest.shards) && manifest.shards.length === 16) structural++;
  if (policy.translation_policy && JSON.stringify(policy.translation_policy.production_default_allow) === JSON.stringify(['EDITORIAL_VERIFIED'])) structural++;
  let total = 0;
  let unique = new Set();
  let shardOk = true;
  for (const h of '0123456789abcdef') {
    const p = path.join(repo, '_generated/learning-network/shards', `${h}.json`);
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (data.schema !== 'tieng-trung-learning-network-shard-v1' || data.shard !== h || !Array.isArray(data.lexemes)) shardOk = false;
    for (const row of data.lexemes || []) {
      total++;
      if (!row.id || unique.has(row.id) || crypto.createHash('sha256').update(row.id, 'utf8').digest('hex')[0] !== h) shardOk = false;
      unique.add(row.id);
    }
  }
  if (shardOk) structural++;
  if (total === 18141 && unique.size === 18141) structural++;
} catch (_) {}
console.log(`STRUCTURAL_CHECKS=${structural}/7`);
const green = results.filter(x => x.ok).length;
console.log(`GREEN_CONTRACTS=${green}/${results.length}`);
process.exit(green === 6 && structural === 7 ? 0 : 1);
