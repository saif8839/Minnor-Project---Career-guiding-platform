import { BaseEdge, getBezierPath } from '@xyflow/react';

export default function PathwayEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return <BaseEdge path={path} className={data?.selected ? 'graph-edge--selected' : 'graph-edge--inactive'} />;
}
