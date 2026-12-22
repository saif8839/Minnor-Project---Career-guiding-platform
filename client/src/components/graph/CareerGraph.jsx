import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow } from '@xyflow/react';
import { Minimize2 } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import { chooseGraphNode, fetchChildren, generateChildren, toggleBranchAndLoad } from '../../store/slices/treeSlice';
import CareerNode from './CareerNode';
import PathwayEdge from './PathwayEdge';
import GraphControls from './GraphControls';
import { layoutGraph, projectGraph, visibleGraph } from './graphLayout';
import { resizedViewport, selectedCenter, startingViewport } from './graphViewport';
import './graph.css';

const nodeTypes = Object.fromEntries(
  ['class', 'stream', 'subject', 'branch', 'job', 'skill', 'career'].map(type => [type, CareerNode]),
);
const edgeTypes = { pathway: PathwayEdge };

function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function exitDocumentFullscreen() {
  if (typeof document.exitFullscreen === 'function') return document.exitFullscreen();
  if (typeof document.webkitExitFullscreen === 'function') return document.webkitExitFullscreen();
  return Promise.resolve();
}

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
  const exitButtonRef = useRef(null);
  const returnFocusRef = useRef(null);
  const scrollPositionRef = useRef(null);
  const nativeFullscreen = useRef(false);
  const wasMaximized = useRef(false);
  const [maximized, setMaximized] = useState(false);
  const [lockedHeight, setLockedHeight] = useState(0);
  const initialized = useNodesInitialized();
  const rootId = rootNode?._id ?? 'root';
  const activeId = selectedPath.at(-1)?._id ?? null;
  const positionKey = `${rootId}:${activeId ?? 'none'}:${activeId && expanded[activeId] && graphChildIds[activeId]?.length ? 'open' : 'closed'}`;
  const positionedFor = useRef(savedViewport?.rootId === rootId ? savedViewport.positionKey : null);

  const exitMaximize = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas && fullscreenElement() === canvas) {
      Promise.resolve(exitDocumentFullscreen()).catch(() => {});
    }
    nativeFullscreen.current = false;
    setMaximized(false);
  }, []);

  const enterMaximize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement ? active : null;
    scrollPositionRef.current = { x: window.scrollX, y: window.scrollY };
    setLockedHeight(canvas.getBoundingClientRect().height);
    nativeFullscreen.current = false;
    setMaximized(true);
    try {
      const request = typeof canvas.requestFullscreen === 'function'
        ? canvas.requestFullscreen()
        : typeof canvas.webkitRequestFullscreen === 'function'
          ? canvas.webkitRequestFullscreen()
          : null;
      if (request) {
        Promise.resolve(request).then(() => {
          if (fullscreenElement() === canvas) nativeFullscreen.current = true;
        }).catch(() => { nativeFullscreen.current = false; });
      }
    } catch {
      // The maximized CSS overlay remains active when native fullscreen is blocked.
      nativeFullscreen.current = false;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const handleFullscreenChange = () => {
      if (fullscreenElement() === canvas) {
        nativeFullscreen.current = true;
        setMaximized(true);
      } else if (nativeFullscreen.current) {
        nativeFullscreen.current = false;
        setMaximized(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!maximized) return undefined;
    const body = document.body;
    const root = document.documentElement;
    const previous = {
      bodyOverflow: body.style.overflow,
      rootOverflow: root.style.overflow,
      bodyPaddingRight: body.style.paddingRight,
    };
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    const handleKeyDown = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      exitMaximize();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      root.style.overflow = previous.rootOverflow;
      body.style.overflow = previous.bodyOverflow;
      body.style.paddingRight = previous.bodyPaddingRight;
    };
  }, [maximized, exitMaximize]);

  useEffect(() => {
    if (maximized) {
      wasMaximized.current = true;
      const frame = window.requestAnimationFrame(() => exitButtonRef.current?.focus());
      return () => window.cancelAnimationFrame(frame);
    }
    if (wasMaximized.current) {
      wasMaximized.current = false;
      const previous = returnFocusRef.current;
      returnFocusRef.current = null;
      const saved = scrollPositionRef.current;
      scrollPositionRef.current = null;
      let timer;
      const frame = window.requestAnimationFrame(() => {
        if (previous?.isConnected) previous.focus({ preventScroll: true });
        // Chrome may adjust scroll after the focus change; restore the exact
        // pre-fullscreen position on the next task.
        if (saved) timer = window.setTimeout(() => window.scrollTo(saved.x, saved.y), 50);
      });
      return () => {
        window.cancelAnimationFrame(frame);
        if (timer) window.clearTimeout(timer);
      };
    }
    return undefined;
  }, [maximized]);

  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas && fullscreenElement() === canvas) {
        Promise.resolve(exitDocumentFullscreen()).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    let previous = { width: canvas.clientWidth, height: canvas.clientHeight };
    const observer = new ResizeObserver(() => {
      const next = { width: canvas.clientWidth, height: canvas.clientHeight };
      const viewport = resizedViewport(flow.getViewport(), previous, next);
      if (viewport) flow.setViewport(viewport, { duration: 0 });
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
    <div className="graph-canvas-frame"
      style={maximized && lockedHeight ? { height: `${lockedHeight}px` } : undefined}>
      <div ref={canvasRef}
        className={`graph-canvas${maximized ? ' graph-canvas--maximized' : ''}`}
        role="region" aria-label={maximized ? 'Career pathway graph, fullscreen' : 'Career pathway graph'}>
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
          <GraphControls activeId={activeId} maximized={maximized}
            onMaximize={enterMaximize} onExit={exitMaximize} />
        </ReactFlow>
        {maximized && (
          <button ref={exitButtonRef} type="button" className="graph-exit"
            title="Exit fullscreen (Esc)" onClick={exitMaximize}>
            <Minimize2 size={17} aria-hidden="true" />
            <span>Exit fullscreen</span>
          </button>
        )}
        {!nodes.length && <p className="graph-empty">Search for a starting point or wait for career options to load.</p>}
      </div>
    </div>
  );
}

export default function CareerGraph({ savedViewport, onSaveViewport }) {
  return <ReactFlowProvider><GraphView savedViewport={savedViewport} onSaveViewport={onSaveViewport} /></ReactFlowProvider>;
}
