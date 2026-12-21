import { categoryLabel } from '../utils/categoryLabel';

export default function PathSteps({ nodes, onSelect }) {
  return (
    <ol className="path-steps" aria-label="Selected steps in order">
      {nodes.map((node, index) => (
        <li key={node._id}>
          <span className="path-marker" aria-hidden="true">{index + 1}</span>
          <div>
            <span className="workspace-label">{categoryLabel(node.category)}</span>
            {onSelect ? (
              <button type="button" className="path-step-button" onClick={() => onSelect(node._id)}
                aria-label={`Backtrack to ${node.label}`} aria-current={index === nodes.length - 1 ? 'step' : undefined}>
                {node.label}
              </button>
            ) : <strong>{node.label}</strong>}
          </div>
        </li>
      ))}
    </ol>
  );
}
