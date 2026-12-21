import { useReactFlow } from '@xyflow/react';
import { Focus, LocateFixed, Minus, Plus } from 'lucide-react';

export default function GraphControls({ activeId }) {
  const flow = useReactFlow();
  const duration = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
  const locate = () => {
    const node = flow.getNode(activeId);
    if (node) flow.setCenter(node.position.x + (node.measured?.width ?? 224) / 2,
      node.position.y + (node.measured?.height ?? 118) / 2,
      { zoom: Math.max(flow.getZoom(), 0.85), duration: duration() });
  };
  return (
    <div className="graph-controls" role="group" aria-label="Graph viewport controls">
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => flow.zoomIn({ duration: duration() })}><Plus size={18} /></button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => flow.zoomOut({ duration: duration() })}><Minus size={18} /></button>
      <button type="button" aria-label="Fit graph to view" title="Fit graph to view" onClick={() => flow.fitView({ padding: 0.18, duration: duration() })}><Focus size={18} /></button>
      <button type="button" aria-label="Locate selected node" title="Locate selected node" disabled={!activeId}
        onClick={locate}><LocateFixed size={18} /></button>
    </div>
  );
}
