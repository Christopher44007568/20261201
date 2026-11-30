export interface CsvTable {
  fileName: string;
  headers: string[];
  rows: string[][];
}

export interface CandidateKey {
  id: string;
  name: string;
  leftColumns: string[];
  rightColumns: string[];
}

export interface MultiplicityBucket {
  label: string;
  min: number;
  max: number | null;
  keyCount: number;
  rowCount: number;
}

export interface TableKeyProfile {
  rowCount: number;
  nullKeyRows: number;
  blankComponentRows: number;
  distinctKeys: number;
  uniqueKeyRows: number;
  duplicateKeyRows: number;
  duplicateGroups: number;
  uniquenessRate: number;
  maxMultiplicity: number;
  buckets: MultiplicityBucket[];
}

export interface JoinEstimate {
  matchedKeys: number;
  leftOnlyKeys: number;
  rightOnlyKeys: number;
  leftOrphanRows: number;
  rightOrphanRows: number;
  estimatedJoinRows: number;
  amplificationVsLeft: number;
  amplificationVsRight: number;
  maxPairFanout: number;
  manyToManyKeys: number;
}

export interface KeyEvaluation {
  key: CandidateKey;
  left: TableKeyProfile;
  right: TableKeyProfile;
  join: JoinEstimate;
}
