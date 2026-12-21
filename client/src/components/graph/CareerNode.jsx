import { Handle, Position } from '@xyflow/react';
import { CategoryIcon } from '../Category';
import { categoryLabel } from '../../utils/categoryLabel';

export default function CareerNode({ data, type }) {
  const { node, selected } = data;
  return (
    <div className={`graph-node graph-node--${type} ${selected ? 'graph-node--selected' : ''}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span className="graph-node__category"><CategoryIcon node={node} className="h-4 w-4" emojiClassName="text-base" /> {categoryLabel(node.category) || 'Career'}</span>
      <strong>{node.label}</strong>
      {node.description && <span className="graph-node__description">{node.description}</span>}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
