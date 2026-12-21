import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { chooseGraphNode, fetchChildren, generateChildren, toggleBranchAndLoad } from '../../store/slices/treeSlice';
import CareerNode from './CareerNode';
import PathwayEdge from './PathwayEdge';
import GraphControls from './GraphControls';
import { layoutGraph, projectGraph, visibleGraph } from './graphLayout';
import { selectedCenter, startingViewport } from './graphViewport';
import './graph.css';

const nodeTypes = Object.fromEntries(
  ['class', 'stream', 'subject', 'branch', 'job', 'skill', 'career'].map(type => [type, CareerNode]),
);
const edgeTypes = { pathway: PathwayEdge };

function GraphView({ savedViewport, onSaveViewport }) {
  const dispatch = useDispatch();
  const { rootNode, selectedPath, graphChildren, graphNodes, graphChildIds, expanded, branches } = useSelector(s => s.tree);
  const expand = useCallback(id => dispatch(toggleBranchAndLoad(id)), [dispatch]);
  const retry = useCallback(id => dispatch(fetchChildren(id)), [dispatch]);
  const generate = useCallback(id => dispatch(generateChildren(id)), [dispatch]);
  const [measurements, setMeasurements] = useState({});
  const { nodes: layoutNodes, edges } = useMemo(
    () => {
      const { roots, children } = visibleGraph(rootNode, graphNodes, graphChildIds, expanded);
      const heights = Object.fromEntries(Object.entries(measurements).map(([id, size]) => [id, size.height]));
      return layoutGraph(projectGraph(roots, children, selectedPath), heights);
    },
    [rootNode, graphNodes, graphChildIds, expanded, selectedPath, measurements],
  );
  const nodes = useMemo(() => layoutNodes.map(node => ({
    ...node,
    measured: measurements[node.id],
    data: {
      ...node.data,
      expanded: !!expanded[node.id],
      status: branches[node.id],
      loaded: Object.hasOwn(graphChildren, node.id),
      childCount: graphChildIds[node.id]?.length ?? 0,
      onExpand: expand,
      onRetry: retry,
      onGenerate: generate,
    },
  })), [layoutNodes, measurements, expanded, branches, graphChildren, graphChildIds, expand, retry, generate]);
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
  const rootId = rootNode?._id ?? 'root';
  const activeId = selectedPath.at(-1)?._id ?? null;
  const positionKey = `${rootId}:${activeId ?? 'none'}:${activeId && expanded[activeId] && graphChildIds[activeId]?.length ? 'open' : 'closed'}`;
  const positionedFor = useRef(savedViewport?.rootId === rootId ? savedViewport.positionKey : null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    let previous = { width: canvas.clientWidth, height: canvas.clientHeight };
    const observer = new ResizeObserver(() => {
      const next = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (previous.width && previous.height && next.width && next.height &&
        (next.width !== previous.width || next.height !== previous.height)) {
        const viewport = flow.getViewport();
        // Keep the same graph-space point centered on orientation or layout changes.
        flow.setViewport({
          x: viewport.x + (next.width - previous.width) / 2,
          y: viewport.y + (next.height - previous.height) / 2,
          zoom: viewport.zoom,
        }, { duration: 0 });
      }
      previous = next;
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [flow]);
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
      const node = measured.find(n => n.id === String(activeId));
      if (!node) return;
      const children = expanded[activeId]
        ? measured.filter(n => String(n.data.node.parentId) === String(activeId))
        : [];
      const center = selectedCenter(node, children, width, flow.getZoom());
      flow.setCenter(center.x, center.y, {
        zoom: flow.getZoom(),
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180,
      });
    }
    positionedFor.current = positionKey;
  }, [initialized, nodes, positionKey, activeId, expanded, flow]);
  return (
    <div ref={canvasRef} className="graph-canvas" role="region" aria-label="Career pathway graph">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs><linearGradient id="graph-path-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fff5f5" /><stop offset="50%" stopColor="#ff7777" />
          <stop offset="100%" stopColor="#d43d40" />
        </linearGradient></defs>
      </svg>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        defaultViewport={savedViewport?.rootId === rootId ? savedViewport.viewport : undefined}
        onMoveEnd={(_, viewport) => onSaveViewport({ rootId, positionKey, viewport })}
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

export default function CareerGraph({ savedViewport, onSaveViewport }) {
  return <ReactFlowProvider><GraphView savedViewport={savedViewport} onSaveViewport={onSaveViewport} /></ReactFlowProvider>;
}
