import { ChevronDown, ChevronUp, FileText, Route } from 'lucide-react';
import Card from './ui/Card';
import Button from './ui/Button';
import PathSteps from './PathSteps';

export default function PathPanel({ nodes, canSummarise, open, onToggle, onSelect, onSummarise }) {
  return (
    <Card as="aside" className="path-panel" aria-labelledby="path-title">
      <div className="panel-heading path-heading">
        <Route size={19} aria-hidden="true" />
        <h2 id="path-title">Selected path</h2>
        <button type="button" className="path-toggle" aria-expanded={open} aria-controls="selected-path-steps"
          onClick={onToggle} aria-label={`${open ? 'Collapse' : 'Expand'} selected path, ${nodes.length} ${nodes.length === 1 ? 'step' : 'steps'}`}>
          <span>{nodes.length} {nodes.length === 1 ? 'step' : 'steps'}</span>
          {open ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
        </button>
      </div>
      <div id="selected-path-steps" hidden={!open}>
        {nodes.length ? <PathSteps nodes={nodes} onSelect={onSelect} /> : (
          <p className="path-placeholder">Your steps will appear here as you explore.</p>
        )}
      </div>
      <div className="path-submit">
        <Button id="summarise-path-btn" disabled={!canSummarise} className="w-full" onClick={onSummarise}>
          <FileText size={16} aria-hidden="true" /> Generate summary
        </Button>
        <p>{nodes.length ? 'Review the timeline and guidance for these steps.' : 'Choose a starting point to generate a summary.'}</p>
      </div>
    </Card>
  );
}
