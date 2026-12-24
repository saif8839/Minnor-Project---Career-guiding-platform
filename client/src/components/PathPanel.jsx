import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, FileText, Link2, Route } from 'lucide-react';
import Card from './ui/Card';
import Button from './ui/Button';
import PathSteps from './PathSteps';
import AiPrivacyNote from './AiPrivacyNote';
import { copyPathLink, pathShareUrl } from '../utils/pathUrl';

export default function PathPanel({ nodes, canSummarise, open, onToggle, onSelect, onSummarise, shareIds = [] }) {
  const [share, setShare] = useState({ state: 'idle', url: '' });
  const shareUrl = pathShareUrl(shareIds);
  const feedback = share.url === shareUrl ? share.state : 'idle';

  async function copyLink() {
    const result = await copyPathLink(shareUrl);
    setShare({ state: result.ok ? 'copied' : 'failed', url: result.url });
  }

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
      {nodes.length > 0 && (
        <div className="path-share">
          <Button variant="secondary" size="sm" className="w-full" onClick={copyLink}>
            {feedback === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            Copy path link
          </Button>
          {feedback === 'copied' && <p className="path-share-note" role="status"><Link2 size={13} aria-hidden="true" /> Link copied to the clipboard.</p>}
          {feedback === 'failed' && (
            <>
              <p className="path-share-note" role="alert">Copying wasn’t available. Select and copy this link instead.</p>
              <input className="path-share-input" readOnly value={shareUrl} aria-label="Path link"
                onFocus={event => event.target.select()} onClick={event => event.target.select()} />
            </>
          )}
        </div>
      )}
      <div className="path-submit">
        <Button id="summarise-path-btn" disabled={!canSummarise} className="w-full" onClick={onSummarise}>
          <FileText size={16} aria-hidden="true" /> Generate summary
        </Button>
        <p>{nodes.length ? 'Review the timeline and guidance for these steps.' : 'Choose a starting point to generate a summary.'}</p>
        <AiPrivacyNote className="mt-2" />
      </div>
    </Card>
  );
}
