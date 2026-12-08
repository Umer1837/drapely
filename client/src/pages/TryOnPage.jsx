import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { catalogueApi, tryOnApi } from '../api/drapely.js';
import BuyOnBrandButton from '../components/BuyOnBrandButton.jsx';
import { EmptyState, PageLoader, Spinner } from '../components/Feedback.jsx';
import { CheckIcon, SparkleIcon, UploadIcon } from '../components/Icons.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuthedImage } from '../hooks/useAuthedImage.js';
import { sizedImage } from '../utils/format.js';

const PHOTO_RULE = 'Please upload a JPG or PNG image up to 10 MB.';
const FAILURE = 'Try-on could not be generated. Please try again.';
const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 3000; // FR-35
// The server fails a session after TRYON_TIMEOUT_SECONDS (FR-37); this is only a safety net.
const CLIENT_TIMEOUT_MS = 300_000;
const STEPS = ['queued', 'processing', 'completed'];

const PROVIDER_NOTES = {
  huggingface:
    'Powered by free open-source try-on models on Hugging Face (FASHN VTON, Leffa, IDM-VTON, OOTDiffusion). If one is busy, the next is used automatically. A try-on usually takes 30-60 seconds.',
  fashn: 'Powered by the FASHN AI virtual try-on service.',
  mock: 'Demo mode: previews come from an offline stand-in, not an AI model.',
};

/** FR-35: Queued > Processing > Completed (or Failed). */
function StatusSteps({ status }) {
  const failed = status === 'failed';
  const reached = failed ? -1 : STEPS.indexOf(status);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold" aria-label="Try-on status">
      {STEPS.map((step, index) => {
        const done = index < reached || (status === 'completed' && index === reached);
        const current = index === reached && status !== 'completed';
        return (
          <li key={step} className="flex items-center gap-2">
            {index > 0 && <span className="text-muted">&rsaquo;</span>}
            <span
              aria-current={current ? 'step' : undefined}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                done ? 'bg-success-soft text-success' : current ? 'bg-ink text-canvas' : 'bg-sand text-muted'
              }`}
            >
              {done && <CheckIcon className="h-3 w-3" />}
              {current && <Spinner className="h-3 w-3" label={`${step}`} />}
              {step[0].toUpperCase() + step.slice(1)}
            </span>
          </li>
        );
      })}
      {failed && <li className="rounded-full bg-danger-soft px-2.5 py-1 text-danger">Failed</li>}
    </ol>
  );
}

/** UI-07 Virtual Try-On (UC-07, SDS Figure 6). */
export default function TryOnPage() {
  const { productId } = useParams();
  const { showError, toast } = useNotify();
  const [product, setProduct] = useState(null);
  const [productMissing, setProductMissing] = useState(false);
  const [usage, setUsage] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [session, setSession] = useState(null);
  const [starting, setStarting] = useState(false);
  const startedAt = useRef(null);
  const inputRef = useRef(null);

  const resultImage = useAuthedImage(session?.id, 'result', Boolean(session?.hasResult));

  useEffect(() => {
    catalogueApi
      .product(productId)
      .then(setProduct)
      .catch((error) => (error.status === 404 || error.status === 400 ? setProductMissing(true) : showError(error)));
  }, [productId, showError]);

  const refreshUsage = useCallback(() => {
    tryOnApi.usage().then(setUsage).catch(() => {});
  }, []);
  useEffect(refreshUsage, [refreshUsage]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Figure 6 loop: ask for the status every 3 seconds until Completed or Failed.
  const sessionId = session?.id;
  const terminal = session ? ['completed', 'failed'].includes(session.status) : true;
  useEffect(() => {
    if (!sessionId || terminal) return undefined;
    const timer = setTimeout(async () => {
      if (Date.now() - startedAt.current > CLIENT_TIMEOUT_MS) {
        setSession((current) => ({ ...current, status: 'failed', message: FAILURE }));
        return;
      }
      try {
        setSession(await tryOnApi.status(sessionId));
      } catch (error) {
        setSession((current) => ({ ...current, status: 'failed', message: error.message }));
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [sessionId, terminal, session]);

  useEffect(() => {
    if (session?.status === 'failed') refreshUsage();
  }, [session?.status, refreshUsage]);

  /** FR-33, checked before upload; the server checks again (NFR-07). */
  const choose = (candidate) => {
    if (!candidate) return;
    if (!['image/jpeg', 'image/png'].includes(candidate.type) || candidate.size > MAX_BYTES) {
      setFile(null);
      setFileError(PHOTO_RULE);
      return;
    }
    setFileError(null);
    setFile(candidate);
  };

  const generate = async () => {
    if (!file) {
      setFileError(PHOTO_RULE);
      return;
    }
    setStarting(true);
    try {
      const created = await tryOnApi.start(product.id, file);
      startedAt.current = Date.now();
      setSession(created);
      refreshUsage();
    } catch (error) {
      if (error.fields?.includes('photo')) setFileError(error.message);
      else showError(error); // e.g. "Daily try-on limit reached." (FR-38)
      refreshUsage();
    } finally {
      setStarting(false);
    }
  };

  // FR-39: delete the uploaded photo (and result) now instead of after 24 hours.
  const deletePhoto = async () => {
    if (session) {
      try {
        setSession(await tryOnApi.remove(session.id));
        toast('Your photo and result were deleted');
      } catch (error) {
        showError(error);
      }
    }
    setFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  if (productMissing) {
    return (
      <div className="page py-12">
        <EmptyState title="This product is no longer available." action="Browse the catalogue" actionTo="/catalogue" />
      </div>
    );
  }
  if (!product) return <PageLoader />;

  const running = session && !terminal;
  const limitReached = usage && usage.remaining <= 0;

  return (
    <div className="page py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to={`/products/${product.id}`} className="text-sm text-muted hover:text-ink">
            &larr; {product.name}
          </Link>
          <h1 className="mt-1 text-3xl font-semibold">Virtual Try-On</h1>
        </div>
        {usage && (
          <p className={`rounded-full px-3 py-1.5 text-sm font-medium ${limitReached ? 'bg-danger-soft text-danger' : 'bg-sand'}`}>
            {usage.remaining} of {usage.limit} try-ons left today
          </p>
        )}
      </div>
      {usage && PROVIDER_NOTES[usage.provider] && <p className="mt-3 max-w-3xl text-sm text-muted">{PROVIDER_NOTES[usage.provider]}</p>}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="card p-5 sm:p-6" aria-labelledby="step-photo">
          <h2 id="step-photo" className="text-lg font-semibold">
            1. Add your photo
          </h2>
          <div
            className={`mt-4 flex aspect-[2/3] flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed text-center transition-colors ${
              dragging ? 'border-accent bg-accent-soft' : fileError ? 'border-danger/50 bg-danger-soft/40' : 'border-line bg-sand/60'
            }`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files?.[0]);
            }}
          >
            {preview ? (
              <img src={preview} alt="Your chosen photo" className="h-full w-full object-cover" />
            ) : (
              <div className="px-6">
                <UploadIcon className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-3 font-medium">Drop your photo here</p>
                <p className="mt-1 text-sm text-muted">JPG or PNG, up to 10 MB. A front-facing, full-body photo works best.</p>
              </div>
            )}
          </div>
          {fileError && (
            <p className="field-error" role="alert">
              {fileError}
            </p>
          )}
          <input ref={inputRef} id="photo" type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <label htmlFor="photo" className="btn-secondary cursor-pointer">
              Choose photo
            </label>
            <button type="button" className="btn-primary" onClick={generate} disabled={!file || starting || running || limitReached}>
              {starting ? <Spinner className="h-4 w-4" /> : <SparkleIcon className="h-4 w-4" />}
              Generate try-on
            </button>
          </div>
          <p className="mt-4 text-xs text-muted">Your photo is used for this try-on only, is visible only to you and is deleted automatically after 24 hours.</p>
          {(file || session?.hasPhoto) && (
            <button type="button" className="btn-danger btn-sm mt-3" onClick={deletePhoto} disabled={running}>
              Delete my photo
            </button>
          )}
        </section>

        <section className="card p-5 sm:p-6" aria-labelledby="step-preview">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="step-preview" className="text-lg font-semibold">
              2. Preview your look
            </h2>
            {session && <StatusSteps status={session.status} />}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
            <figure>
              <img src={sizedImage(product.images[0], 700)} alt={product.name} className="aspect-[2/3] w-full rounded-2xl object-cover object-top" />
              <figcaption className="mt-2 text-center text-xs text-muted">Product image</figcaption>
            </figure>
            <figure>
              <div className="flex aspect-[2/3] w-full items-center justify-center overflow-hidden rounded-2xl bg-sand text-center">
                {session?.status === 'completed' && resultImage.url ? (
                  <img src={resultImage.url} alt={`You wearing ${product.name}`} className="h-full w-full object-cover" />
                ) : session?.status === 'failed' ? (
                  <div className="px-4">
                    <p className="text-sm font-medium text-danger">{session.message ?? FAILURE}</p>
                    <button type="button" className="btn-secondary btn-sm mt-4" onClick={generate} disabled={!file || limitReached}>
                      Try again
                    </button>
                  </div>
                ) : running || (session?.status === 'completed' && !resultImage.url) ? (
                  <div className="text-muted">
                    <Spinner className="h-8 w-8" />
                    <p className="mt-3 text-sm">Generating try-on...</p>
                  </div>
                ) : session && !session.hasResult ? (
                  <p className="px-4 text-sm text-muted">The result was deleted.</p>
                ) : (
                  <p className="px-4 text-sm text-muted">Your preview will appear here.</p>
                )}
              </div>
              <figcaption className="mt-2 text-center text-xs text-muted">You, wearing it</figcaption>
            </figure>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link to={`/products/${product.id}`} className="btn-secondary">
              Back to product
            </Link>
            <BuyOnBrandButton product={product} className="btn-accent" />
          </div>
        </section>
      </div>
    </div>
  );
}
