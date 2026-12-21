import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { chooseGraphNode } from '../../store/slices/treeSlice';
import CareerNode from './CareerNode';
import PathwayEdge from './PathwayEdge';
import GraphControls from './GraphControls';
import { layoutGraph, projectGraph } from './graphLayout';
import { selectedCenter, startingViewport } from './graphViewport';
import './graph.css';

const nodeTypes = Object.fromEntries(
  ['class', 'stream', 'subject', 'branch', 'job', 'skill', 'career'].map(type => [type, CareerNode]),
);
const edgeTypes = { pathway: PathwayEdge };

function GraphView() {
  const dispatch = useDispatch();
  const { rootNode, selectedPath, graphChildren } = useSelector(s => s.tree);
  const { nodes: layoutNodes, edges } = useMemo(
    () => layoutGraph(projectGraph(rootNode ?? graphChildren.root ?? [], graphChildren, selectedPath)),
    [rootNode, graphChildren, selectedPath],
  );
  const [measurements, setMeasurements] = useState({});
  const nodes = useMemo(() => layoutNodes.map(node => ({
    ...node,
    measured: measurements[node.id],
  })), [layoutNodes, measurements]);
  const onNodesChange = useCallback(changes => {
    const dimensions = changes.filter(change => change.type === 'dimensions' && change.dimensions);
    if (!dimensions.length) return;
    setMeasurements(previous => {
      const next = { ...previous };
      let updated = false;
      for (const change of dimensions) {
        const { width, height } = change.dimensions;
        if (next[change.id]?.width === width && next[change.id]?.height === height) continue;
        next[change.id] = { width, height };
        updated = true;
      }
      return updated ? next : previous;
    });
  }, []);
  const flow = useReactFlow();
  const canvasRef = useRef(null);
  const initialized = useNodesInitialized();
  const positionedFor = useRef(null);
  const rootId = rootNode?._id ?? 'root';
  const activeId = selectedPath.at(-1)?._id ?? null;
  const positionKey = `${rootId}:${activeId ?? 'none'}`;
  useEffect(() => {
    if (!initialized || !nodes.length || positionedFor.current === positionKey) return;
    const measured = flow.getNodes();
    if (measured.length !== nodes.length || measured.some(node => !node.measured?.width || !node.measured?.height)) return;
    const { clientWidth: width, clientHeight: height } = canvasRef.current ?? {};
    if (!width || !height) return;
    if (!activeId) {
      const viewport = startingViewport(measured, width, height);
      if (!viewport) return;
      flow.setViewport(viewport, { duration: 0 });
    } else {
      // Wait for the selected branch's stored children before moving the camera.
      // Only selections (not graph renders or viewport changes) trigger this.
      if (!Object.hasOwn(graphChildren, activeId)) return;
      const node = measured.find(n => n.id === String(activeId));
      if (!node) return;
      const children = measured.filter(n => String(n.data.node.parentId) === String(activeId));
      const center = selectedCenter(node, children, width, flow.getZoom());
      flow.setCenter(center.x, center.y, {
        zoom: flow.getZoom(),
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180,
      });
    }
    positionedFor.current = positionKey;
  }, [initialized, nodes, positionKey, activeId, graphChildren, flow]);
  return (
    <div ref={canvasRef} className="graph-canvas" role="region" aria-label="Career pathway graph">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs><linearGradient id="graph-path-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fff5f5" /><stop offset="50%" stopColor="#ff7777" />
          <stop offset="100%" stopColor="#d43d40" />
        </linearGradient></defs>
      </svg>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, flowNode) => dispatch(chooseGraphNode(flowNode.data.node))}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
        panOnDrag zoomOnScroll zoomOnPinch zoomOnDoubleClick
        minZoom={0.25} maxZoom={2}
        colorMode="dark" proOptions={{ hideAttribution: true }}
        ariaLabelConfig={{ 'node.a11yDescription.default': 'Click to explore this career option' }}>
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#574044" />
        <GraphControls activeId={activeId} />
      </ReactFlow>
      {!nodes.length && <p className="graph-empty">Search for a starting point or wait for career options to load.</p>}
    </div>
  );
}

export default function CareerGraph() {
  return <ReactFlowProvider><GraphView /></ReactFlowProvider>;
}
