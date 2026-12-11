/**
 * Number of entries in src/data/vocab.json. loadVocab() refuses data with a
 * different count, so a truncated download or a stale cache fails loudly.
 * vocab.integrity.test.ts keeps this in step with the committed file:
 * update it whenever `npm run build:vocab` changes the entry count.
 */
export const EXPECTED_VOCAB_COUNT = 5921
