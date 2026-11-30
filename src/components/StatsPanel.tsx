import type { CsvTable, KeyEvaluation, TableKeyProfile } from '../lib/types';

function pct(x: number): string {
  return (x * 100).toFixed(2) + '%';
}

function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(3);
}

function TableProfileCard({ title, fileName, profile }: { title: string; fileName: string; profile: TableKeyProfile }) {
  const maxBucket = Math.max(1, ...profile.buckets.map((b) => b.keyCount));
  return (
    <div className="card">
      <h3>
        {title} <code>{fileName}</code>
      </h3>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-value">{profile.rowCount}</span>
          <span className="stat-label">总行数</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.distinctKeys}</span>
          <span className="stat-label">不同键数</span>
        </div>
        <div className="stat">
          <span className="stat-value">{pct(profile.uniquenessRate)}</span>
          <span className="stat-label">唯一率</span>
        </div>
        <div className="stat warn">
          <span className="stat-value">{profile.nullKeyRows}</span>
          <span className="stat-label">空键行</span>
        </div>
        <div className="stat warn">
          <span className="stat-value">{profile.duplicateGroups}</span>
          <span className="stat-label">重复组</span>
        </div>
        <div className="stat warn">
          <span className="stat-value">{profile.maxMultiplicity}</span>
          <span className="stat-label">最大重复</span>
        </div>
      </div>
      <div className="buckets">
        <div className="buckets-title">一键对多行分布（每键行数 → 键数）</div>
        {profile.buckets.map((b) => (
          <div key={b.label} className="bucket-row">
            <span className="bucket-label">{b.label}</span>
            <div className="bucket-bar-wrap">
              <div className="bucket-bar" style={{ width: `${(b.keyCount / maxBucket) * 100}%` }} />
            </div>
            <span className="bucket-count">
              {b.keyCount} 键 / {b.rowCount} 行
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StatsPanel({
  evaluation,
  left,
  right,
}: {
  evaluation: KeyEvaluation;
  left: CsvTable;
  right: CsvTable;
}) {
  const j = evaluation.join;
  return (
    <div className="stats-panel">
      <div className="profile-cards">
        <TableProfileCard title="左表" fileName={left.fileName} profile={evaluation.left} />
        <TableProfileCard title="右表" fileName={right.fileName} profile={evaluation.right} />
      </div>
      <div className="card join-card">
        <h3>连接预估（未实际合并数据）</h3>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-value">{j.matchedKeys}</span>
            <span className="stat-label">匹配键数</span>
          </div>
          <div className="stat warn">
            <span className="stat-value">{j.leftOrphanRows}</span>
            <span className="stat-label">左表孤儿行</span>
          </div>
          <div className="stat warn">
            <span className="stat-value">{j.rightOrphanRows}</span>
            <span className="stat-label">右表孤儿行</span>
          </div>
          <div className="stat">
            <span className="stat-value">{j.estimatedJoinRows}</span>
            <span className="stat-label">预计连接行数</span>
          </div>
          <div className="stat">
            <span className="stat-value">{fmt(j.amplificationVsLeft)}×</span>
            <span className="stat-label">放大(相对左表)</span>
          </div>
          <div className="stat">
            <span className="stat-value">{fmt(j.amplificationVsRight)}×</span>
            <span className="stat-label">放大(相对右表)</span>
          </div>
          <div className="stat danger">
            <span className="stat-value">{j.manyToManyKeys}</span>
            <span className="stat-label">多对多键数</span>
          </div>
          <div className="stat danger">
            <span className="stat-value">{j.maxPairFanout}</span>
            <span className="stat-label">单键最大扇出</span>
          </div>
        </div>
        {j.manyToManyKeys > 0 && (
          <div className="alert">⚠ 存在多对多键，直接连接会产生行数膨胀，建议先聚合或去重。</div>
        )}
        {(evaluation.left.nullKeyRows > 0 || evaluation.right.nullKeyRows > 0) && (
          <div className="alert">⚠ 存在空键行，这些行不参与匹配，也不会计入孤儿统计。</div>
        )}
      </div>
    </div>
  );
}
