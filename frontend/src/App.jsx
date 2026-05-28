import { useState, useRef, useEffect, useCallback } from "react";
import {
  Upload,
  Button,
  Card,
  Table,
  Tabs,
  Typography,
  Spin,
  Alert,
  Space,
  Input,
  Tag,
} from "antd";
import {
  InboxOutlined,
  ScanOutlined,
  LockOutlined,
  LeftOutlined,
  RightOutlined,
  CameraOutlined,
} from "@ant-design/icons";
import axios from "axios";
import "./index.css";

const { Title, Text } = Typography;
const { Dragger } = Upload;
const API = "";

// ── Shared components ────────────────────────────────────────────────────────

function ConfidenceTag({ value }) {
  const cls =
    value >= 80 ? "confidence-high" : value >= 50 ? "confidence-mid" : "confidence-low";
  return <span className={cls}>{value}%</span>;
}

function RegionResult({ region, label }) {
  const columns = [
    { title: "#", dataIndex: "key", width: 48 },
    { title: "Extracted Text", dataIndex: "text", ellipsis: true },
    {
      title: "Confidence",
      dataIndex: "confidence",
      width: 120,
      render: (v) => <ConfidenceTag value={v} />,
    },
  ];
  const data = region.detections.map((d, i) => ({
    key: i + 1,
    text: d.text,
    confidence: d.confidence,
  }));

  return (
    <div style={{ marginBottom: 24 }}>
      {label && (
        <Text strong style={{ display: "block", marginBottom: 8, fontSize: 14 }}>
          {label}
        </Text>
      )}
      <div className="image-pair">
        <div className="image-box">
          <h4>Original</h4>
          <img src={`data:image/jpeg;base64,${region.original}`} alt="original" />
        </div>
        <div className="image-box">
          <h4>Annotated</h4>
          <img src={`data:image/jpeg;base64,${region.annotated}`} alt="annotated" />
        </div>
      </div>
      {data.length > 0 ? (
        <Table columns={columns} dataSource={data} pagination={false} size="small" bordered />
      ) : (
        <Alert message="No text detected." type="info" showIcon />
      )}
    </div>
  );
}

function DrawingCanvas({ src, rects, onRectsChange }) {
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const isDrawing = useRef(false);
  const startPos = useRef(null);
  const rectsRef = useRef(rects);

  useEffect(() => { rectsRef.current = rects; }, [rects]);

  const drawAll = useCallback((currentRects, inProgress = null) => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    canvas.width = img.offsetWidth;
    canvas.height = img.offsetHeight;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    currentRects.forEach((r, i) => {
      const x = r.x * canvas.width;
      const y = r.y * canvas.height;
      const w = r.w * canvas.width;
      const h = r.h * canvas.height;
      ctx.fillStyle = "rgba(22,119,255,0.1)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#1677ff";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#1677ff";
      ctx.fillRect(x, y, 24, 18);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText(`#${i + 1}`, x + 3, y + 13);
    });

    if (inProgress) {
      ctx.fillStyle = "rgba(255,77,79,0.1)";
      ctx.fillRect(inProgress.x, inProgress.y, inProgress.w, inProgress.h);
      ctx.strokeStyle = "#ff4d4f";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(inProgress.x, inProgress.y, inProgress.w, inProgress.h);
      ctx.setLineDash([]);
    }
  }, []);

  useEffect(() => { drawAll(rects); }, [rects, src, drawAll]);

  const getPos = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
    };
  };

  const onMouseDown = (e) => { isDrawing.current = true; startPos.current = getPos(e); };

  const onMouseMove = (e) => {
    if (!isDrawing.current) return;
    const cur = getPos(e);
    const s = startPos.current;
    const canvas = canvasRef.current;
    drawAll(rectsRef.current, {
      x: Math.min(s.x, cur.x) * canvas.width,
      y: Math.min(s.y, cur.y) * canvas.height,
      w: Math.abs(cur.x - s.x) * canvas.width,
      h: Math.abs(cur.y - s.y) * canvas.height,
    });
  };

  const onMouseUp = (e) => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    const cur = getPos(e);
    const s = startPos.current;
    const newRect = {
      x: Math.min(s.x, cur.x),
      y: Math.min(s.y, cur.y),
      w: Math.abs(cur.x - s.x),
      h: Math.abs(cur.y - s.y),
    };
    if (newRect.w > 0.01 && newRect.h > 0.01) {
      onRectsChange([...rectsRef.current, newRect]);
    } else {
      drawAll(rectsRef.current);
    }
  };

  return (
    <div style={{ position: "relative", width: "100%", userSelect: "none" }}>
      <img
        ref={imgRef}
        src={`data:image/jpeg;base64,${src}`}
        alt="preview"
        draggable={false}
        style={{ width: "100%", display: "block", borderRadius: 6, border: "1px solid #d9d9d9" }}
        onLoad={() => drawAll(rectsRef.current)}
      />
      <canvas
        ref={canvasRef}
        style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", cursor: "crosshair" }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={() => { isDrawing.current = false; drawAll(rectsRef.current); }}
      />
    </div>
  );
}

// ── Upload tab ────────────────────────────────────────────────────────────────

function UploadTab() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [password, setPassword] = useState("");
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [wrongPassword, setWrongPassword] = useState(false);
  const [previews, setPreviews] = useState(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [allRects, setAllRects] = useState([]);
  const [result, setResult] = useState(null);

  const loadPreview = async (f, pw) => {
    setError(null);
    const form = new FormData();
    form.append("file", f);
    if (pw) form.append("password", pw);
    try {
      const res = await axios.post(`${API}/preview`, form);
      const pages = res.data.pages;
      setPreviews(pages);
      setAllRects(pages.map(() => []));
      setCurrentPage(0);
      setPasswordRequired(false);
      setWrongPassword(false);
    } catch (e) {
      const detail = e.response?.data?.detail;
      if (detail === "password_required") setPasswordRequired(true);
      else if (detail === "incorrect_password") { setPasswordRequired(true); setWrongPassword(true); }
      else setError(typeof detail === "string" ? detail : e.message || "Preview failed.");
    }
  };

  const handleUnlock = () => { setWrongPassword(false); loadPreview(file, password); };

  const handleRun = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (password) form.append("password", password);
      const crops = allRects.map((r) => (r.length > 0 ? r : null));
      form.append("crops", JSON.stringify(crops));
      const res = await axios.post(`${API}/ocr`, form);
      setResult(res.data);
    } catch (e) {
      const detail = e.response?.data?.detail;
      if (detail === "password_required") setPasswordRequired(true);
      else if (detail === "incorrect_password") { setPasswordRequired(true); setWrongPassword(true); }
      else setError(typeof detail === "string" ? detail : e.message || "OCR failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (f) => {
    setFile(f);
    setPreviews(null);
    setAllRects([]);
    setResult(null);
    setError(null);
    setPasswordRequired(false);
    setWrongPassword(false);
    setPassword("");
    setCurrentPage(0);
    loadPreview(f, null);
  };

  const pageRects = allRects[currentPage] ?? [];
  const setPageRects = (rects) =>
    setAllRects((prev) => prev.map((r, i) => (i === currentPage ? rects : r)));
  const deleteRect = (idx) => setPageRects(pageRects.filter((_, i) => i !== idx));

  const totalDetections =
    result?.pages.reduce((s, p) => s + p.regions.reduce((rs, r) => rs + r.detections.length, 0), 0) ?? 0;

  const resultTabItems =
    result?.pages.map((page, i) => ({
      key: String(i),
      label: result.pages.length === 1 ? "Result" : `Page ${i + 1}`,
      children:
        page.regions.length === 1 ? (
          <RegionResult region={page.regions[0]} />
        ) : (
          page.regions.map((region, j) => (
            <RegionResult key={j} region={region} label={`Region #${j + 1}`} />
          ))
        ),
    })) ?? [];

  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Card>
        <Dragger
          beforeUpload={(f) => { handleFileSelect(f); return false; }}
          maxCount={1}
          accept=".jpg,.jpeg,.png,.webp,.pdf"
          showUploadList
          disabled={loading}
        >
          <p className="ant-upload-drag-icon"><InboxOutlined /></p>
          <p className="ant-upload-text">Click or drag a file here</p>
          <p className="ant-upload-hint">JPG · PNG · WEBP · PDF</p>
        </Dragger>
      </Card>

      {passwordRequired && (
        <Card>
          <Space direction="vertical" style={{ width: "100%" }}>
            <Alert
              type={wrongPassword ? "error" : "warning"}
              message={wrongPassword ? "Incorrect password — try again." : "This PDF is password protected."}
              showIcon
              icon={<LockOutlined />}
            />
            <Input.Password
              placeholder="Enter PDF password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onPressEnter={handleUnlock}
              autoFocus
            />
            <Button type="primary" onClick={handleUnlock} disabled={!password}>Unlock</Button>
          </Space>
        </Card>
      )}

      {previews && (
        <Card
          title={
            <Space>
              <span>
                {pageRects.length === 0
                  ? "Draw regions to OCR — or run on the full page"
                  : `${pageRects.length} region(s) selected`}
              </span>
              {previews.length > 1 && (
                <Space size="small">
                  <Button size="small" icon={<LeftOutlined />} disabled={currentPage === 0} onClick={() => setCurrentPage((p) => p - 1)} />
                  <Text style={{ fontSize: 13 }}>Page {currentPage + 1} / {previews.length}</Text>
                  <Button size="small" icon={<RightOutlined />} disabled={currentPage === previews.length - 1} onClick={() => setCurrentPage((p) => p + 1)} />
                </Space>
              )}
            </Space>
          }
          extra={<Button size="small" onClick={() => setPageRects([])} disabled={pageRects.length === 0}>Clear page</Button>}
        >
          <DrawingCanvas src={previews[currentPage]} rects={pageRects} onRectsChange={setPageRects} />

          {pageRects.length > 0 && (
            <Space wrap style={{ marginTop: 10 }}>
              {pageRects.map((_, i) => (
                <Tag key={i} closable onClose={() => deleteRect(i)} color="blue">
                  Region #{i + 1}
                </Tag>
              ))}
            </Space>
          )}

          <div style={{ marginTop: 16, display: "flex", justifyContent: "center" }}>
            <Button type="primary" size="large" icon={<ScanOutlined />} onClick={handleRun} loading={loading} disabled={loading}>
              {loading ? "Processing…" : "Run OCR"}
            </Button>
          </div>
        </Card>
      )}

      {error && <Alert type="error" message={error} showIcon closable />}

      {loading && (
        <Card style={{ textAlign: "center", padding: "40px 0" }}>
          <Spin size="large" tip="Running OCR — this may take a moment on first run…" />
        </Card>
      )}

      {result && !loading && (
        <Card className="results-card" title={`Detected ${totalDetections} text regions`}>
          <Tabs items={resultTabItems} defaultActiveKey="0" type="card" />
        </Card>
      )}
    </Space>
  );
}

// ── Camera tab ────────────────────────────────────────────────────────────────

function CameraTab() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
      });
      videoRef.current.srcObject = stream;
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setError("Camera access denied. Open this page via ngrok HTTPS on your phone and grant camera permission.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setResult(null);
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);

    canvas.toBlob(async (blob) => {
      setLoading(true);
      setResult(null);
      setError(null);
      try {
        const form = new FormData();
        form.append("file", new File([blob], "capture.jpg", { type: "image/jpeg" }));
        const res = await axios.post(`${API}/ocr`, form);
        setResult(res.data.pages[0]?.regions[0] ?? null);
      } catch (e) {
        const detail = e.response?.data?.detail;
        setError(typeof detail === "string" ? detail : e.message || "OCR failed.");
      } finally {
        setLoading(false);
      }
    }, "image/jpeg", 0.92);
  };

  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Alert
        type="info"
        showIcon
        message={<>To use on your phone, run <Text code>ngrok http 5173</Text> and open the HTTPS URL on your phone.</>}
      />

      <Card>
        <div style={{ position: "relative", background: "#000", borderRadius: 6, overflow: "hidden", minHeight: cameraActive ? "auto" : 200 }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: "100%", display: "block" }}
          />
          {!cameraActive && (
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#8c8c8c" }}>
              <CameraOutlined style={{ fontSize: 48, marginBottom: 8 }} />
              <Text type="secondary" style={{ color: "#8c8c8c" }}>Camera not started</Text>
            </div>
          )}
        </div>

        <div style={{ marginTop: 16, display: "flex", justifyContent: "center", gap: 8 }}>
          {!cameraActive ? (
            <Button type="primary" icon={<CameraOutlined />} onClick={startCamera}>
              Start Camera
            </Button>
          ) : (
            <>
              <Button type="primary" icon={<ScanOutlined />} onClick={capture} loading={loading} disabled={loading}>
                {loading ? "Processing…" : "Capture & OCR"}
              </Button>
              <Button danger onClick={stopCamera}>Stop Camera</Button>
            </>
          )}
        </div>
      </Card>

      {error && <Alert type="error" message={error} showIcon closable />}

      {loading && (
        <Card style={{ textAlign: "center", padding: "40px 0" }}>
          <Spin size="large" tip="Running OCR…" />
        </Card>
      )}

      {result && !loading && (
        <Card className="results-card" title={`Detected ${result.detections.length} text regions`}>
          <RegionResult region={result} />
        </Card>
      )}
    </Space>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const tabItems = [
    { key: "upload", label: <><InboxOutlined /> Upload File</>, children: <UploadTab /> },
    { key: "camera", label: <><CameraOutlined /> Live Camera</>, children: <CameraTab /> },
  ];

  return (
    <div className="page-wrap">
      <div className="header">
        <Title level={2} style={{ marginBottom: 4 }}>
          <ScanOutlined style={{ marginRight: 8 }} />
          OCR Demo
        </Title>
        <Text type="secondary">Upload an image or PDF, or use your phone camera — supports English &amp; Thai</Text>
      </div>

      <Tabs items={tabItems} defaultActiveKey="upload" size="large" />
    </div>
  );
}
