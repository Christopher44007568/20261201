import { CHECK_TYPE_LABELS, type CheckResult, type ReviewStatus } from '../types';

interface Props {
  result: CheckResult;
  resolution: ReviewStatus | undefined;
  onResolve: (status: ReviewStatus) => void;
}

const VERDIT_TEXT: Record<CheckResult['verdict'], string> = {
  match: '一致',
  mismatch: '不一致',
  missing: '未检出/缺失',
};

const RESOLUTION_TEXT: Record<ReviewStatus, string> = {
  pending: '待处理',
  reviewed: '已确认',
  ignored: '已忽略',
};

export function CheckRow({ result, resolution, onResolve }: Props) {
  const effective: ReviewStatus = resolution ?? 'pending';
  return (
    <div className={`check check-${result.verdict}`}>
      <div className="check-head">
        <strong>{CHECK_TYPE_LABELS[result.type]}</strong>
        <span className={`verdict verdict-${result.verdict}`}>
          {VERDIT_TEXT[result.verdict]}
        </span>
        {result.verdict !== 'match' && (
          <span className={`resolution resolution-${effective}`}>
            {RESOLUTION_TEXT[effective]}
          </span>
        )}
      </div>
      <p className="check-detail">{result.detail}</p>
      {result.verdict !== 'match' && (
        <div className="check-actions">
          <button
            type="button"
            className="btn btn-mini"
            onClick={() => onResolve('reviewed')}
          >
            标记已确认
          </button>
          <button
            type="button"
            className="btn btn-mini"
            onClick={() => onResolve('ignored')}
          >
            忽略
          </button>
          <button
            type="button"
            className="btn btn-mini"
            onClick={() => onResolve('pending')}
          >
            重置为待处理
          </button>
        </div>
      )}
    </div>
  );
}
