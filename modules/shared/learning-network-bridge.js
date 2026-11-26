(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TiengTrungLearningNetworkBridge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STATUS = {
    VERIFIED: { visible: true, bucket: 'confirmed', label_vi: '' },
    SOURCE_CLAIM: { visible: true, bucket: 'source', label_vi: 'Theo nguon' },
    CANDIDATE: { visible: true, bucket: 'suggested', label_vi: 'Co the lien quan' },
    REVIEW: { visible: false, bucket: 'hidden', label_vi: '' }
  };
  var STATUS_CODE = { V: 'VERIFIED', S: 'SOURCE_CLAIM', C: 'CANDIDATE', R: 'REVIEW' };
  var TRANSLATION_CODE = {
    E: 'EDITORIAL_VERIFIED',
    S: 'SOURCE_RESOLVED',
    SC: 'SOURCE_RESOLVED_CONSISTENT',
    R: 'REVIEW_REQUIRED',
    M: 'MISSING_OR_UNRESOLVED',
    '': null
  };

  function clonePresentation(x) {
    return { visible: !!x.visible, bucket: x.bucket, label_vi: x.label_vi || '' };
  }

  function getRelationPresentation(input) {
    var status = typeof input === 'string' ? input : input && input.status;
    if (!Object.prototype.hasOwnProperty.call(STATUS, status)) {
      return { visible: false, bucket: 'hidden', label_vi: '', status: status || 'UNKNOWN' };
    }
    var out = clonePresentation(STATUS[status]);
    out.status = status;
    return out;
  }

  function canShowTranslation(record) {
    var status = record && (record.translation_quality_status || record.translation_quality_tier);
    return status === 'EDITORIAL_VERIFIED';
  }

  function resolveLexeme(input) {
    input = input || {};
    var lexemes = Array.isArray(input.lexemes) ? input.lexemes.slice() : [];
    var explicit = input.lexeme_id || input.lexemeId || null;
    var entity = input.entity_id || input.entityId || null;
    function lexemeId(x) { return x && (x.lexeme_id || x.id); }
    function entityId(x) { return x && (x.entity_id || x.e); }

    if (explicit) {
      var exact = lexemes.find(function (x) { return lexemeId(x) === explicit; });
      return exact ? { status: 'RESOLVED', lexeme: exact, candidates: [exact] } : { status: 'NOT_FOUND', lexeme: null, candidates: [] };
    }

    var candidates = entity ? lexemes.filter(function (x) { return entityId(x) === entity; }) : lexemes;
    if (candidates.length === 0) return { status: 'NOT_FOUND', lexeme: null, candidates: [] };
    if (candidates.length === 1) return { status: 'RESOLVED', lexeme: candidates[0], candidates: candidates };
    return { status: 'AMBIGUOUS', lexeme: null, candidates: candidates };
  }

  function joinUrl(base, rel) {
    return String(base || '').replace(/\/$/, '') + '/' + String(rel || '').replace(/^\//, '');
  }

  async function defaultFetchJson(url) {
    if (typeof fetch !== 'function') throw new Error('fetch unavailable');
    var response = await fetch(url, { cache: 'no-store' });
    if (!response || !response.ok) throw new Error('HTTP ' + (response && response.status));
    return response.json();
  }

  async function sha256Hex(value) {
    if (typeof require === 'function') {
      try { return require('crypto').createHash('sha256').update(String(value), 'utf8').digest('hex'); } catch (_) {}
    }
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    throw new Error('SHA-256 unavailable');
  }

  async function loadManifest(options) {
    options = options || {};
    var fetchJson = options.fetchJson || defaultFetchJson;
    var baseUrl = options.baseUrl || '_generated/learning-network';
    try { return await fetchJson(joinUrl(baseUrl, 'manifest.json')); } catch (_) { return null; }
  }

  async function loadShardForLexeme(lexemeId, options) {
    options = options || {};
    if (!lexemeId) return null;
    var fetchJson = options.fetchJson || defaultFetchJson;
    var baseUrl = options.baseUrl || '_generated/learning-network';
    try {
      var hex = await sha256Hex(lexemeId);
      return await fetchJson(joinUrl(baseUrl, 'shards/' + hex.charAt(0) + '.json'));
    } catch (_) {
      return null;
    }
  }

  function expandProvenance(ids, manifest) {
    var dict = manifest && Array.isArray(manifest.provenance_dictionary) ? manifest.provenance_dictionary : [];
    return Array.isArray(ids) ? ids.map(function (i) { return dict[i]; }).filter(function (x) { return typeof x === 'string'; }) : [];
  }

  function normalizeRelation(rel, manifest) {
    if (!Array.isArray(rel)) return null;
    var edgeType, target, statusCode, provenanceIds, translationCode;
    if (rel.length >= 5) {
      edgeType = rel[0]; target = rel[1]; statusCode = rel[2]; provenanceIds = rel[3]; translationCode = rel[4];
    } else if (rel.length >= 3) {
      edgeType = 'LEXEME_HAS_HANZI'; target = rel[0]; statusCode = rel[1]; provenanceIds = rel[2]; translationCode = '';
    } else {
      return null;
    }
    var status = STATUS_CODE[statusCode] || 'UNKNOWN';
    return {
      edge_type: edgeType,
      target_node: target,
      status: status,
      presentation: getRelationPresentation(status),
      provenance: expandProvenance(provenanceIds, manifest),
      translation_quality_status: Object.prototype.hasOwnProperty.call(TRANSLATION_CODE, translationCode) ? TRANSLATION_CODE[translationCode] : 'UNKNOWN'
    };
  }

  async function getLexemeRecord(lexemeId, options) {
    options = options || {};
    if (!lexemeId) return null;
    var manifest = options.manifest || await loadManifest(options);
    var shard = await loadShardForLexeme(lexemeId, options);
    if (!shard || !Array.isArray(shard.lexemes)) return null;
    var raw = shard.lexemes.find(function (x) { return x && x.id === lexemeId; });
    if (!raw) return null;
    var entityRelations = shard.entities && raw.e && Array.isArray(shard.entities[raw.e]) ? shard.entities[raw.e] : [];
    return {
      lexeme_id: raw.id,
      entity_id: raw.e,
      surface: raw.s,
      traditional: raw.t,
      pinyin: raw.p,
      meaning_en: raw.m,
      frequency: raw.f,
      is_polysemous_entity: raw.x === 1,
      provenance: expandProvenance(raw.v, manifest),
      hanzi_relations: Array.isArray(raw.h) ? raw.h.map(function (x) { return normalizeRelation(x, manifest); }).filter(Boolean) : [],
      entity_relations: entityRelations.map(function (x) { return normalizeRelation(x, manifest); }).filter(Boolean)
    };
  }

  return {
    resolveLexeme: resolveLexeme,
    getRelationPresentation: getRelationPresentation,
    canShowTranslation: canShowTranslation,
    normalizeRelation: normalizeRelation,
    loadManifest: loadManifest,
    loadShardForLexeme: loadShardForLexeme,
    getLexemeRecord: getLexemeRecord
  };
});
