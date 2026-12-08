import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { catalogueApi, profileApi, tryOnApi } from '../api/drapely.js';
import ChipGroup from '../components/ChipGroup.jsx';
import { PageLoader, Spinner } from '../components/Feedback.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { formatDateTime, sizedImage, titleCase } from '../utils/format.js';

const SEASONS = ['summer', 'winter', 'spring', 'autumn', 'all-season'];
const STATUS_STYLE = {
  completed: 'bg-success-soft text-success',
  failed: 'bg-danger-soft text-danger',
  queued: 'bg-sand text-muted',
  processing: 'bg-sand text-ink',
};

/** UI-08 Profile and Preferences (UC-06, FR-10, FR-30) plus recent try-ons (FR-39). */
export default function ProfilePage() {
  const { updateUser } = useAuth();
  const { showError, toast } = useNotify();
  const [profile, setProfile] = useState(null);
  const [options, setOptions] = useState(null);
  const [fullName, setFullName] = useState('');
  const [prefs, setPrefs] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState(null);

  useEffect(() => {
    Promise.all([profileApi.get(), catalogueApi.filters()])
      .then(([data, filters]) => {
        setProfile(data);
        setFullName(data.user.fullName);
        setPrefs({ ...data.preferences, maxBudget: data.preferences.maxBudget ?? '' });
        setOptions(filters);
      })
      .catch(showError);
    tryOnApi
      .list()
      .then((data) => setSessions(data.items))
      .catch(() => setSessions([]));
  }, [showError]);

  const categories = useMemo(() => {
    if (!options) return [];
    return options.categories.filter((c) => !prefs?.gender || c.gender === prefs.gender || c.gender === 'unisex');
  }, [options, prefs?.gender]);

  if (!profile || !prefs || !options) return <PageLoader />;

  const set = (key) => (value) => setPrefs((current) => ({ ...current, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    const found = {};
    if (!fullName.trim()) found.fullName = 'Please enter your full name.';
    if (prefs.maxBudget !== '' && (!Number.isFinite(Number(prefs.maxBudget)) || Number(prefs.maxBudget) < 0)) {
      found.maxBudget = 'Maximum budget must be a positive number.';
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const validCategoryIds = new Set(categories.map((c) => c.id));
      const data = await profileApi.update({
        fullName: fullName.trim(),
        preferences: {
          ...prefs,
          categoryIds: prefs.categoryIds.filter((id) => validCategoryIds.has(id)),
          maxBudget: prefs.maxBudget === '' ? null : Number(prefs.maxBudget),
        },
      });
      setProfile(data);
      setPrefs({ ...data.preferences, maxBudget: data.preferences.maxBudget ?? '' });
      updateUser({ fullName: data.user.fullName });
      toast('Preferences saved');
    } catch (error) {
      if (error.fields?.length) setErrors(Object.fromEntries(error.fields.map((f) => [f, error.message])));
      else showError(error);
    } finally {
      setSaving(false);
    }
  };

  const deleteSession = async (id) => {
    try {
      const updated = await tryOnApi.remove(id);
      setSessions((list) => list.map((s) => (s.id === id ? { ...s, ...updated } : s)));
      toast('Photo and result deleted');
    } catch (error) {
      showError(error);
    }
  };

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-semibold">Profile and preferences</h1>
      <p className="mt-1 text-sm text-muted">Your preferences decide what appears under &ldquo;Recommended for you&rdquo;.</p>

      <form onSubmit={save} className="mt-8 grid gap-6 lg:grid-cols-3" noValidate>
        <section className="card p-6" aria-labelledby="account-heading">
          <h2 id="account-heading" className="text-lg font-semibold">
            Account
          </h2>
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="fullName" className="label">
                Full name
              </label>
              <input
                id="fullName"
                className={`input ${errors.fullName ? 'input-error' : ''}`}
                value={fullName}
                maxLength={100}
                onChange={(event) => setFullName(event.target.value)}
                aria-invalid={Boolean(errors.fullName)}
              />
              {errors.fullName && <p className="field-error">{errors.fullName}</p>}
            </div>
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input id="email" className="input bg-sand text-muted" value={profile.user.email} readOnly />
            </div>
          </div>
        </section>

        <section className="card p-6 lg:col-span-2" aria-labelledby="prefs-heading">
          <h2 id="prefs-heading" className="text-lg font-semibold">
            Shopping preferences
          </h2>
          <div className="mt-5 space-y-6">
            <div>
              <p className="label">I shop for</p>
              <ChipGroup
                multiple={false}
                options={[
                  { value: 'women', label: 'Women' },
                  { value: 'men', label: 'Men' },
                ]}
                selected={prefs.gender}
                onChange={set('gender')}
                ariaLabel="Gender"
              />
            </div>
            <div>
              <p className="label">My sizes</p>
              <ChipGroup options={options.sizes} selected={prefs.sizes} onChange={set('sizes')} ariaLabel="Sizes" />
            </div>
            <div>
              <p className="label">Favourite brands</p>
              <ChipGroup options={options.brands.map((b) => ({ value: b.id, label: b.name }))} selected={prefs.brandIds} onChange={set('brandIds')} ariaLabel="Brands" />
            </div>
            <div>
              <p className="label">Favourite categories</p>
              <ChipGroup
                options={categories.map((c) => ({ value: c.id, label: prefs.gender ? c.name : `${c.name} (${c.gender})` }))}
                selected={prefs.categoryIds}
                onChange={set('categoryIds')}
                ariaLabel="Categories"
              />
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor="maxBudget" className="label">
                  Maximum budget (Rs)
                </label>
                <input
                  id="maxBudget"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  className={`input ${errors.maxBudget ? 'input-error' : ''}`}
                  value={prefs.maxBudget}
                  onChange={(event) => set('maxBudget')(event.target.value)}
                  placeholder="No limit"
                  aria-invalid={Boolean(errors.maxBudget)}
                />
                {errors.maxBudget && <p className="field-error">{errors.maxBudget}</p>}
              </div>
              <div>
                <p className="label">Seasons</p>
                <ChipGroup options={SEASONS.map((s) => ({ value: s, label: titleCase(s) }))} selected={prefs.seasons} onChange={set('seasons')} ariaLabel="Seasons" />
              </div>
            </div>
          </div>
          <div className="mt-8 flex justify-end">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving && <Spinner className="h-4 w-4" />}
              Save preferences
            </button>
          </div>
        </section>
      </form>

      <section className="mt-10" aria-labelledby="tryons-heading">
        <h2 id="tryons-heading" className="text-xl font-semibold">
          Your try-ons
        </h2>
        <p className="mt-1 text-sm text-muted">Photos and results are deleted automatically 24 hours after each try-on.</p>
        {sessions === null ? (
          <div className="skeleton mt-4 h-20" />
        ) : sessions.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-line bg-surface px-5 py-6 text-sm text-muted">You have not tried anything on yet. Open a product and choose &ldquo;Try it on&rdquo;.</p>
        ) : (
          <ul className="card mt-4 divide-y divide-line">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                {session.productImage && <img src={sizedImage(session.productImage, 120)} alt="" className="h-16 w-11 rounded-lg object-cover object-top" />}
                <div className="min-w-0 flex-1">
                  <Link to={`/try-on/${session.productId}`} className="font-medium hover:underline">
                    {session.productName}
                  </Link>
                  <p className="text-xs text-muted">{formatDateTime(session.createdAt)}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[session.status]}`}>{titleCase(session.status)}</span>
                {session.hasPhoto || session.hasResult ? (
                  <button type="button" className="btn-danger btn-sm" onClick={() => deleteSession(session.id)}>
                    Delete photo
                  </button>
                ) : (
                  <span className="text-xs text-muted">Photo deleted</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
