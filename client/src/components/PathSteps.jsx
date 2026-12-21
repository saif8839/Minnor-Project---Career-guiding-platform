import { categoryLabel } from '../utils/categoryLabel';

export default function PathSteps({ nodes }) {
  return (
    <ol className="path-steps" aria-label="Selected steps in order">
      {nodes.map((node, index) => (
        <li key={node._id}>
          <span className="path-marker" aria-hidden="true">{index + 1}</span>
          <div>
            <span className="workspace-label">{categoryLabel(node.category)}</span>
            <strong>{node.label}</strong>
          </div>
        </li>
      ))}
    </ol>
  );
}
