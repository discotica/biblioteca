<script lang="ts">
  import { nombreGenero, nombrePais, nombreSello, porNombreVisible, t } from '$lib/i18n';
  import { onMount, tick } from 'svelte';
  import { goto, pushState } from '$app/navigation';
  import { page } from '$app/state';
  import AccesoPagina from '$lib/components/account/AccesoPagina.svelte';
  import AccesoTitulo from '$lib/components/account/AccesoTitulo.svelte';
  import RadarPips from '$lib/components/RadarPips.svelte';
  import RadarVisual from '$lib/components/RadarVisual.svelte';
  import { Button, Combobox, Cover, Field, FormPanel, Icon, LoadingIndicator, Notice, Select, Textarea, type ComboboxOption } from '$lib/ui';
  import { normalizeSearch } from '$lib/ui/combobox';
  import { user } from '$lib/stores/authStore';
  import { knownProfileRole, loadProfileRole } from '$lib/stores/profileRole';
  import {
    CONTRIBUTION_STEPS,
    errorsForStep,
    firstInvalidField,
    firstStepWithError,
    stepOfField,
    visibleStep,
    type ContributionField,
    type ContributionStep
  } from '$lib/domain/contributionSteps';
  import {
    completeRadar,
    describeContributionError,
    hasRatedRadar,
    radarSummary,
    type CatalogCreation,
    type ContributionRadar
  } from '$lib/domain/contributionContract';
  import {
    compareNames,
    doneScreen,
    duplicateNotice,
    pinIndependent,
    similarSearchTerms,
    submitLabel,
    submitLead
  } from '$lib/domain/suggestFlow';
  import { studioReleaseHref } from '$lib/domain/studio';
  import {
    RELEASE_TYPE_OPTIONS,
    adminCreateDraftFromSuggestion,
    checkSourceDuplicate,
    contributionFieldErrors,
    createContributionDraft,
    inspectSource,
    loadContribution,
    loadContributionDictionaries,
    saveContributionDraft,
    searchArtistNames,
    searchLabelNames,
    similarCatalogNames,
    sourceProviderFor,
    submitContribution,
    updateSubmittedContribution,
    type ContributionFieldErrors,
    type ContributionPayload,
    type ContributionStatus,
    type DetectedMetadata,
    type ProfileRole,
    type ReleaseTypeSlug
  } from '$lib/stores/contributionsStore';

  // Sugerir por pasos (U13): fuente → revisar datos → nota → enviar. Desde U19 es la única
  // entrada para crear, también para admin y desde «Nuevo lanzamiento» del Estudio. Lo que cambia
  // por rol es el envío: comunidad y colaborador mandan a su cola; admin crea un borrador del
  // catálogo. Entre visitas, el borrador de la propuesta (Guardar borrador y /sugerir?draft=<uuid>).

  type StepState = { sugerirPaso?: ContributionStep };

  const editorialEnabled = import.meta.env.VITE_EDITORIAL_ENABLED === 'true';
  const SOURCE_ERROR = t('sugerir.usaUnaUrlHttpsDeBandcamp');
  const FIELD_IDS: Record<ContributionField, string> = {
    source: 'source-url',
    title: 'title',
    primary_artists: 'primary-artists',
    release_type: 'release-type',
    release_date: 'release-date',
    genres: 'genres',
    countries: 'countries',
    label: 'label',
    radar: 'radar'
  };
  const typeOptions = [{ value: '', label: t('sugerir.seleccionaYConfirma') }, ...RELEASE_TYPE_OPTIONS];
  const emptyRadar = (): ContributionRadar => ({ experimental: 0, denso: 0, sintetico: 0, bailable: 0, rapido: 0 });

  let sourceUrl = $state('');
  let title = $state('');
  let primaryArtists = $state<string[]>([]);
  let collaborators = $state<string[]>([]);
  let releaseType = $state<ReleaseTypeSlug | ''>('');
  let releaseDate = $state('');
  let genres = $state<string[]>([]);
  let countries = $state<string[]>([]);
  /** El sello es un Combobox de un solo valor: lista de cero o un nombre. */
  let labelValue = $state<string[]>([]);
  let radar = $state<ContributionRadar>(emptyRadar());
  let teamNote = $state('');
  let detectedMetadata = $state<DetectedMetadata>({});
  /** URL de la última detección: si no cambia, el paso 1 solo continúa. */
  let detectedUrl = $state('');
  /** Ya hay datos que revisar (detectados, escritos o de un borrador). */
  let hasData = $state(false);
  let detectionState = $state<'idle' | 'loading' | 'available' | 'unavailable'>('idle');
  /** Aviso de duplicado de la última detección (U19). */
  let duplicate = $state<ReturnType<typeof duplicateNotice>>(null);
  let draftId = $state('');
  let resumedStatus = $state<ContributionStatus | null>(null);
  /**
   * U19 (G3): la propuesta ya la tomó el equipo (corrigió, marcó lista o decidió). Quien la
   * propuso la ve, pero ya no la edita; el servidor rechaza el guardado con contribution_taken.
   */
  let lockedReason = $state('');
  /** El último envío fue una edición de lo ya enviado (pantalla final «Cambios guardados»). */
  let savedEdit = $state(false);
  let reviewerNote = $state('');
  let loadingDraft = $state(false);
  let busy = $state<'save' | 'submit' | ''>('');
  let error = $state('');
  let success = $state(false);
  /** Borrador del catálogo que creó admin. */
  let created = $state<CatalogCreation | null>(null);
  let saved = $state('');
  let fieldErrors = $state<ContributionFieldErrors>({});
  // Todos los roles con sesión ven el formulario al instante; el rol se lee en paralelo y solo
  // decide el envío.
  const initialRole = knownProfileRole($user?.id);
  let role = $state<ProfileRole | ''>(initialRole ?? '');
  let roleLoaded = $state(initialRole !== null);
  /** Paso inicial sin entrada en el historial: el 2 al retomar un borrador. */
  let fallbackStep = $state<ContributionStep>(1);
  let sourceInput = $state<HTMLInputElement>();
  let stepHeading = $state<HTMLHeadingElement>();
  let genreOptions = $state<ComboboxOption[]>([]);
  let countryOptions = $state<ComboboxOption[]>([]);

  const step = $derived(visibleStep((page.state as StepState).sugerirPaso, hasData, fallbackStep));
  const draftParam = $derived(page.url.searchParams.get('draft'));
  // Admin no guarda borradores de propuesta: su envío crea directamente el borrador del catálogo.
  const isAdmin = $derived(role === 'admin');
  /** U19: el autor edita su propuesta enviada mientras nadie del equipo la haya tomado. */
  const editingSubmitted = $derived(resumedStatus === 'pending');
  const canSaveDraft = $derived(resumedStatus !== 'changes_requested' && !editingSubmitted && roleLoaded && !isAdmin);
  const loginHref = $derived(`/auth/login?redirect=${encodeURIComponent(page.url.pathname + page.url.search)}`);
  const sourceUnchanged = $derived(hasData && sourceUrl.trim() === detectedUrl);
  const typeLabel = $derived(RELEASE_TYPE_OPTIONS.find((option) => option.value === releaseType)?.label ?? '');
  const label = $derived(labelValue[0]?.trim() ?? '');
  const done = $derived(
    savedEdit
      ? {
          title: t('sugerir.cambiosGuardados'),
          text: t('sugerir.tuPropuestaSiguePendienteDeRevision'),
          actions: [{ label: t('sugerir.verMisAportes'), href: '/mis-aportes', variant: 'secondary' as const }]
        }
      : doneScreen(role, created ? studioReleaseHref(created.release_id) : null)
  );

  /** Búsqueda de nombres del catálogo para un Combobox (con "Añadir" si no existe). */
  class NameSearch {
    query = $state('');
    found = $state<string[]>([]);
    loading = $state(false);
    #timer: ReturnType<typeof setTimeout> | undefined;
    #sequence = 0;
    #search: (query: string) => Promise<string[]>;

    constructor(search: (query: string) => Promise<string[]>) {
      this.#search = search;
    }

    run(query: string) {
      clearTimeout(this.#timer);
      const sequence = ++this.#sequence;
      if (query.trim().length < 2) {
        this.found = [];
        this.loading = false;
        return;
      }
      this.loading = true;
      this.#timer = setTimeout(async () => {
        const found = await this.#search(query).catch(() => [] as string[]);
        if (sequence !== this.#sequence) return;
        this.found = found;
        this.loading = false;
      }, 200);
    }
  }
  const asOptions = (names: string[], visible = (name: string) => name) => names.map((name) => ({ value: name, label: visible(name) }));
  const primarySearch = new NameSearch(searchArtistNames);
  const collaboratorSearch = new NameSearch(searchArtistNames);
  const labelSearch = new NameSearch(searchLabelNames);
  $effect(() => primarySearch.run(primarySearch.query));
  $effect(() => collaboratorSearch.run(collaboratorSearch.query));
  $effect(() => labelSearch.run(labelSearch.query));
  // «Independiente» siempre arriba (U19), también antes de escribir.
  const labelOptions = $derived(asOptions(pinIndependent(labelSearch.found), nombreSello));

  /**
   * Aviso de nombres parecidos (U19): un artista o sello que no está en el catálogo se crea al
   * aceptar (o al crear el borrador, si es admin). Al escribir uno nuevo («Añadir «…»»), Sugerir
   * enseña los que se escriben casi igual para elegir el existente. Los detectados en la fuente no
   * avisan: un compilado traería decenas de avisos.
   */
  class SimilarNames {
    similar = $state<Record<string, string[]>>({});
    #asked = new Set<string>();
    #kind: 'artists' | 'labels';

    constructor(kind: 'artists' | 'labels') {
      this.#kind = kind;
    }

    /** Para el `oncreate` del Combobox: devuelve el texto tal cual y busca parecidos. */
    check = (text: string) => {
      const name = text.trim();
      if (name && !this.#asked.has(name)) {
        this.#asked.add(name);
        similarCatalogNames(this.#kind, similarSearchTerms(name))
          .then((candidates) => compareNames(name, candidates).similar)
          .catch(() => [] as string[])
          .then((similar) => (this.similar = { ...this.similar, [name]: similar }));
      }
      return text;
    };

    of(value: string): string[] {
      return this.similar[value.trim()] ?? [];
    }
  }
  const artistNames = new SimilarNames('artists');
  const labelNames = new SimilarNames('labels');

  const clean = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);
  const replaceName = (values: string[], from: string, to: string) =>
    values.map((value) => (value === from ? to : value)).filter((value, index, list) => list.findIndex((other) => normalizeSearch(other) === normalizeSearch(value)) === index);

  function useExisting(field: 'primary' | 'collaborators' | 'label', from: string, to: string) {
    if (field === 'primary') primaryArtists = replaceName(primaryArtists, from, to);
    else if (field === 'collaborators') collaborators = replaceName(collaborators, from, to);
    else labelValue = [to];
  }

  function payload(): ContributionPayload {
    // A medias también se guarda, para retomar el borrador; enviar pide los cinco ejes.
    const marked = Object.values(radar).some((level) => level > 0) ? completeRadar($state.snapshot(radar)) : null;
    return {
      version: 3,
      title: title.trim(),
      primary_artists: clean(primaryArtists),
      collaborators: clean(collaborators),
      release_type: releaseType,
      release_date: releaseDate,
      genres: clean(genres),
      countries: clean(countries),
      label,
      ...(marked ? { radar: marked } : {}),
      // La observación de admin va al historial (p_reason); en la propuesta sería la reseña.
      ...(teamNote.trim() && !isAdmin ? { team_note: teamNote.trim() } : {})
    };
  }

  function requestInput() {
    return {
      sourceUrl: sourceUrl.trim(),
      sourceProvider: sourceProviderFor(sourceUrl)!,
      payload: payload(),
      detectedMetadata
    };
  }

  function populate(contribution: NonNullable<Awaited<ReturnType<typeof loadContribution>>>) {
    sourceUrl = contribution.source_url;
    detectedUrl = contribution.source_url.trim();
    title = contribution.payload.title ?? '';
    primaryArtists = [...(contribution.payload.primary_artists ?? [])];
    collaborators = [...(contribution.payload.collaborators ?? [])];
    releaseType = contribution.payload.release_type ?? '';
    releaseDate = contribution.payload.release_date ?? '';
    genres = [...(contribution.payload.genres ?? [])];
    countries = [...(contribution.payload.countries ?? [])];
    labelValue = contribution.payload.label ? [contribution.payload.label] : [];
    radar = completeRadar(contribution.payload.radar) ?? emptyRadar();
    teamNote = contribution.payload.team_note ?? '';
    detectedMetadata = contribution.detected_metadata ?? {};
    detectionState = contribution.detected_metadata?.source_available === false ? 'unavailable' : 'available';
    draftId = contribution.id;
    resumedStatus = contribution.status;
    reviewerNote = contribution.reviewer_note ?? '';
    fallbackStep = 2;
    hasData = true;
  }

  onMount(async () => {
    loadContributionDictionaries()
      .then((values) => {
        genreOptions = asOptions(porNombreVisible(values.genres, nombreGenero), nombreGenero);
        countryOptions = asOptions(porNombreVisible(values.countries, nombrePais), nombrePais);
      })
      // Sin la lista no se puede elegir; el servidor rechaza cualquier valor de fuera.
      .catch(() => {});

    if (!$user) return;
    const requestedId = draftParam;
    if (editorialEnabled && requestedId) loadingDraft = true;
    else if (editorialEnabled) {
      await tick();
      sourceInput?.focus();
    }
    try {
      role = await loadProfileRole($user.id);
    } catch (cause: any) {
      role = '';
      error = cause?.message || t('sugerir.noSePudieronComprobarTusPermisos');
    } finally {
      roleLoaded = true;
    }
    if (!editorialEnabled || !role) {
      loadingDraft = false;
      return;
    }
    if (!requestedId) return;
    try {
      const contribution = await loadContribution(requestedId);
      // Propias: borrador, cambios pedidos o enviada (U19). Enviada y ya tomada, solo para mirar.
      if (!contribution || contribution.author_id !== $user.id || !['draft', 'changes_requested', 'pending', 'ready_for_admin'].includes(contribution.status)) {
        throw new Error(t('sugerir.esteBorradorNoEstaDisponiblePara'));
      }
      populate(contribution);
      if (contribution.status === 'ready_for_admin' || (contribution.status === 'pending' && contribution.taken_at)) {
        lockedReason = describeContributionError({ message: 'contribution_taken' })!.message;
      }
    } catch (cause: any) {
      error = cause?.message || t('sugerir.noSePudoCargarElBorrador');
    } finally {
      loadingDraft = false;
    }
  });

  // Al cambiar de paso (botones o atrás/adelante del navegador), el foco va al
  // título del paso y la vista vuelve al inicio del formulario. Si el cambio lo
  // causó un error, el foco va al campo que lo tiene.
  let shownStep: ContributionStep | null = null;
  let focusAfterStep: ContributionField | null = null;
  $effect(() => {
    const current = step;
    if (shownStep !== null && shownStep !== current) {
      const field = focusAfterStep;
      focusAfterStep = null;
      tick().then(() => {
        if (field) return void document.getElementById(FIELD_IDS[field])?.focus();
        stepHeading?.focus({ preventScroll: true });
        const top = stepHeading?.closest('form')?.getBoundingClientRect().top ?? 0;
        if (top < 0) window.scrollBy({ top: top - 96 });
      });
    }
    shownStep = current;
  });

  function goToStep(next: ContributionStep) {
    error = '';
    saved = '';
    pushState('', { sugerirPaso: next } as App.PageState);
  }

  async function focusField(field: ContributionField | null) {
    if (!field) return;
    await tick();
    document.getElementById(FIELD_IDS[field])?.focus();
  }

  /** Lleva al paso del campo con error y lo enfoca. */
  async function showFieldError(field: ContributionField | null, message: string) {
    error = message;
    const target = field ? stepOfField(field) : step;
    if (target !== step) {
      focusAfterStep = field;
      goToStep(target);
      error = message;
    } else await focusField(field);
  }

  /** Error de un RPC v3: si es de un campo, se marca en su paso; si no, arriba. */
  async function showServerError(cause: any, fallback: string) {
    const described = describeContributionError(cause);
    const field = described?.field && described.field in FIELD_IDS ? (described.field as ContributionField) : null;
    if (described && field) {
      fieldErrors = { [field]: described.message };
      await showFieldError(field, t('sugerir.revisaLosCamposIndicados'));
      return;
    }
    error = described?.message || cause?.message || fallback;
  }

  async function detectar() {
    if (detectionState === 'loading' || busy) return;
    error = '';
    saved = '';
    fieldErrors = {};
    duplicate = null;
    const provider = sourceProviderFor(sourceUrl);
    if (!provider) {
      fieldErrors = { source: SOURCE_ERROR };
      sourceInput?.focus();
      return;
    }
    const url = sourceUrl.trim();
    // Otro enlace es otro lanzamiento: nada del anterior se arrastra, y guardar crea un borrador
    // nuevo en vez de pisar el suyo. Al retomar uno (?draft=), cambiar el enlace es corregirlo.
    if (hasData && !draftParam && url !== detectedUrl) clearRelease();
    detectionState = 'loading';
    // El aviso de duplicado se pide a la vez; si falla, se sigue sin él (el servidor no lo exige).
    const found = checkSourceDuplicate(url).catch(() => null);
    try {
      const detected = await inspectSource(url);
      detectedMetadata = { ...detected, provider };
      title ||= detected.title ?? '';
      if (!primaryArtists.length) primaryArtists = clean(detected.artists ?? []);
      releaseDate ||= detected.release_date ?? '';
      detectionState = detected.source_available === false ? 'unavailable' : 'available';
    } catch {
      detectedMetadata = { provider, source_available: false };
      detectionState = 'unavailable';
    }
    duplicate = duplicateNotice(await found, { role, draftId });
    detectedUrl = url;
    hasData = true;
    // Con un duplicado, el aviso se lee en el paso 1 antes de seguir.
    if (!duplicate) goToStep(2);
  }

  async function continuar() {
    if (step === 1) {
      if (sourceUnchanged && sourceProviderFor(sourceUrl)) goToStep(2);
      else await detectar();
      return;
    }
    if (step === 2) {
      const errors = errorsForStep(contributionFieldErrors(sourceUrl, payload()), 2);
      fieldErrors = errors;
      if (Object.keys(errors).length) {
        error = t('sugerir.revisaLosCamposObligatoriosIndicados');
        await focusField(firstInvalidField(errors));
        return;
      }
      goToStep(3);
      return;
    }
    if (step === 3) {
      goToStep(4);
      return;
    }
    await enviar();
  }

  function atras() {
    if (step > 1) goToStep((step - 1) as ContributionStep);
  }

  async function guardar() {
    if (busy) return;
    error = '';
    saved = '';
    fieldErrors = {};
    if (!sourceProviderFor(sourceUrl)) {
      fieldErrors = { source: SOURCE_ERROR };
      if (step !== 1) goToStep(1);
      await focusField('source');
      return;
    }
    busy = 'save';
    try {
      const contribution = draftId
        ? await saveContributionDraft(draftId, requestInput())
        : await createContributionDraft(requestInput());
      draftId = contribution.id;
      resumedStatus = 'draft';
      saved = t('sugerir.borradorGuardadoPuedesRetomarloDesdeTu');
    } catch (cause: any) {
      await showServerError(cause, t('sugerir.noSePudoGuardarElBorrador'));
    } finally {
      busy = '';
    }
  }

  /** Comunidad y colaborador: a su cola. Admin: borrador del catálogo, sin cola (U19). */
  async function enviar() {
    if (busy) return;
    error = '';
    saved = '';
    const errors = contributionFieldErrors(sourceUrl, payload());
    fieldErrors = errors;
    if (firstStepWithError(errors)) {
      await showFieldError(firstInvalidField(errors), t('sugerir.revisaLosCamposObligatoriosIndicados'));
      return;
    }
    busy = 'submit';
    try {
      if (isAdmin) {
        created = await adminCreateDraftFromSuggestion({ ...requestInput(), reason: teamNote.trim() || undefined });
      } else if (editingSubmitted) {
        await updateSubmittedContribution(draftId, requestInput());
        savedEdit = true;
      } else {
        if (!draftId) {
          const contribution = await createContributionDraft(requestInput());
          draftId = contribution.id;
        }
        await submitContribution(draftId, requestInput());
        resumedStatus = 'pending';
      }
      success = true;
    } catch (cause: any) {
      // Alguien del equipo la tomó mientras el autor la editaba: queda para mirar, con el motivo.
      if (cause?.message === 'contribution_taken') {
        // Lo que se muestra es lo guardado (con la corrección del equipo), no el cambio que no entró.
        const stored = await loadContribution(draftId).catch(() => null);
        if (stored) populate(stored);
        lockedReason = describeContributionError(cause)!.message;
      }
      else await showServerError(cause, isAdmin ? t('sugerir.noSePudoCrearElBorrador') : t('sugerir.noSePudoEnviarLaPropuesta'));
    } finally {
      busy = '';
    }
  }

  /** Vacía lo que describe al lanzamiento en curso. El enlace y el paso los decide quien llama. */
  function clearRelease() {
    title = '';
    primaryArtists = [];
    collaborators = [];
    releaseType = '';
    releaseDate = '';
    genres = [];
    countries = [];
    labelValue = [];
    radar = emptyRadar();
    teamNote = '';
    detectedMetadata = {};
    detectedUrl = '';
    detectionState = 'idle';
    duplicate = null;
    draftId = '';
    resumedStatus = null;
    lockedReason = '';
    savedEdit = false;
    reviewerNote = '';
    fieldErrors = {};
  }

  async function sugerirOtro() {
    sourceUrl = '';
    clearRelease();
    error = '';
    saved = '';
    fallbackStep = 1;
    hasData = false;
    success = false;
    created = null;
    await goto('/sugerir', { replaceState: true, state: {} });
    await tick();
    sourceInput?.focus();
  }

  const list = (values: string[]) => clean(values).join(', ');
  /** El aviso se quita en cuanto están los cinco ejes, sin esperar a «Continuar». */
  const onRadar = (next: Record<string, number>) => {
    if (fieldErrors.radar && hasRatedRadar(next)) fieldErrors = { ...fieldErrors, radar: undefined };
  };
  const radarLine = $derived(radarSummary(radar));
</script>

<svelte:head><title>{t('sugerir.sugerirUnLanzamientoDiscotica')}</title></svelte:head>

{#snippet summaryRow(term: string, value: string, empty = t('sugerir.sinIndicar'))}
  <div class="sugerir__row">
    <dt>{term}</dt>
    <dd class:sugerir__empty={!value}>{value || empty}</dd>
  </div>
{/snippet}

<!-- Nombres nuevos con parecidos en el catálogo (U19): elegir el existente evita el duplicado. -->
{#snippet similarWarning(field: 'primary' | 'collaborators' | 'label', values: string[], checker: SimilarNames)}
  {#each clean(values).filter((name) => checker.of(name).length) as name (name)}
    <Notice class="sugerir__similar" title={t('sugerir.seCreaNuevo', { nombre: name })}>
      {t('sugerir.hayNombresParecidosSiEsEl')}
      {#snippet actions()}
        {#each checker.of(name) as other (other)}
          <Button variant="link" size="sm" onclick={() => useExisting(field, name, other)}>{t('sugerir.usar', { nombre: other })}</Button>
        {/each}
      {/snippet}
    </Notice>
  {/each}
{/snippet}

<!-- Tablero M (U33): un solo panel de 576 sobre el campo de puntos; el progreso, en cuatro barritas. El flujo es el de U13/U19. -->
<AccesoPagina contenedor="narrow" alinea="arriba">
<FormPanel size="wide" class="sugerir">
  <AccesoTitulo titulo={t('comun.sugerirUnLanzamiento')} />
  {#if !editorialEnabled}
    <section class="sugerir__gate">
      <h2>{t('sugerir.sugerenciasTemporalmenteCerradas')}</h2>
      <p>{t('sugerir.estaFuncionTodaviaNoEstaHabilitada')}</p>
    </section>
  {:else if !$user}
    <section class="sugerir__gate">
      <h2>{t('sugerir.iniciaSesionParaProponer')}</h2>
      <p>{t('sugerir.necesitasUnaCuentaParaSugerirLanzamientos')}</p>
      <div class="sugerir__gate-actions">
        <Button href={loginHref}>{t('comun.entrar')}</Button>
        <Button variant="secondary" href="/auth/registro">{t('sugerir.crearUnaCuenta')}</Button>
      </div>
    </section>
  {:else if roleLoaded && !role}
    <section class="sugerir__gate" role="alert">
      <h2>{t('sugerir.noPuedesCrearPropuestas')}</h2>
      <p>{t('sugerir.tuPerfilNoTieneUnRol')}</p>
    </section>
  {:else if loadingDraft}
    <LoadingIndicator label={t('sugerir.cargandoBorrador')} />
  {:else if lockedReason}
    <section class="sugerir__locked" aria-labelledby="locked-title">
      <Notice tone="warning" title={lockedReason}>{t('sugerir.estoEsLoQueEstaGuardado')}</Notice>
      <section class="sugerir__summary" aria-labelledby="locked-title">
        <header><h2 id="locked-title" class="sugerir__locked-title">{title.trim() || t('sugerir.propuestaSinTitulo')}</h2></header>
        <dl>
          {@render summaryRow(t('sugerir.fuente'), sourceUrl)}
          {@render summaryRow(t('comun.artistasPrincipales'), list(primaryArtists))}
          {@render summaryRow(t('comun.colaboradores'), list(collaborators))}
          {@render summaryRow(t('comun.tipo'), typeLabel)}
          {@render summaryRow(t('comun.fecha'), releaseDate)}
          {@render summaryRow(t('comun.generos'), list(genres.map(nombreGenero)))}
          {@render summaryRow(t('sugerir.paises'), list(countries.map(nombrePais)))}
          {@render summaryRow(t('comun.sello'), nombreSello(label))}
          {@render summaryRow(t('comun.radar'), radarLine, t('sugerir.sinMarcar'))}
          {@render summaryRow(t('sugerir.nota'), teamNote.trim(), t('sugerir.sinNota'))}
        </dl>
      </section>
      <div class="sugerir__gate-actions">
        <Button variant="secondary" href="/mis-aportes">{t('sugerir.verMisAportes')}</Button>
      </div>
    </section>
  {:else if success}
    <section class="sugerir__done" role="status">
      <span class="sugerir__done-icon"><Icon name="check" size="md" /></span>
      <h2>{done.title}</h2>
      <p>{done.text}</p>
      <div class="sugerir__gate-actions">
        {#each done.actions as action (action.label)}
          {#if action.restart}
            <Button variant={action.variant} icon="agregar" onclick={sugerirOtro}>{action.label}</Button>
          {:else}
            <Button variant={action.variant} href={action.href}>{action.label}</Button>
          {/if}
        {/each}
      </div>
    </section>
  {:else}
    <!-- Cuatro barritas, sin números ni «1 de 4». El nombre del paso queda para lectores de pantalla. -->
    <ol class="sugerir__steps" aria-label={t('sugerir.pasos')}>
      {#each CONTRIBUTION_STEPS as item (item.step)}
        <li
          class:is-current={item.step === step}
          class:is-done={item.step < step}
          aria-current={item.step === step ? 'step' : undefined}
        >
          <span class="sr-only">{item.label}{#if item.step < step}{t('sugerir.completado')}{/if}</span>
        </li>
      {/each}
    </ol>

    <form class="sugerir__form" novalidate onsubmit={(event) => { event.preventDefault(); void continuar(); }}>
      <h2 class="sugerir__step-title" class:sr-only={step === 1} tabindex="-1" bind:this={stepHeading}>
        <span class="sr-only">{t('sugerir.pasoDe4', { paso: step })} </span>{CONTRIBUTION_STEPS[step - 1].label}
      </h2>

      {#if error}<Notice tone="error">{error}</Notice>{/if}
      {#if resumedStatus === 'changes_requested'}
        <Notice title={t('sugerir.cambiosSolicitados')}>
          {reviewerNote || t('sugerir.actualizaLaPropuestaYVuelveA')}
        </Notice>
      {:else if editingSubmitted}
        <Notice title={t('sugerir.propuestaEnviada')}>{t('sugerir.puedesEditarlaMientrasNadieDelEquipo')}</Notice>
      {/if}

      {#if step === 1}
        <div class="sugerir__source">
          <Field
            label={t('sugerir.enlaceDeLaFuente')}
            type="url"
            id={FIELD_IDS.source}
            bind:value={sourceUrl}
            bind:element={sourceInput}
            placeholder="https://artista.bandcamp.com/album/…"
            hint={t('sugerir.fuentesAdmitidas')}
            error={fieldErrors.source}
            autocomplete="url"
            required
          />
        </div>
        {#if duplicate && sourceUnchanged}
          <Notice class="sugerir__duplicate" title={duplicate.text}>
            {t('sugerir.revisaLoQueYaExisteAntes')}
            {#snippet actions()}
              {#if duplicate?.link}<Button variant="link" size="sm" href={duplicate.link.href}>{duplicate.link.label}</Button>{/if}
            {/snippet}
          </Notice>
        {/if}
      {:else if step === 2}
        <p class="sugerir__lead">{t('sugerir.compruebaLoQueDetectamosYCompleta')}</p>
        {#if detectionState === 'unavailable'}
          <Notice title={t('sugerir.informacionNoDisponible')}>
            {t('sugerir.puedesCompletarLaPropuestaManualmenteLo')}
          </Notice>
        {/if}
        {#if detectedMetadata.cover_url}
          <figure class="sugerir__evidence">
            <div class="sugerir__evidence-cover">
              <Cover src={String(detectedMetadata.cover_url)} alt={t('sugerir.portadaDetectadaPendienteDeVerificacion')} radius="sm" loading="eager" />
            </div>
            <figcaption>{t('sugerir.portadaDetectadaComoEvidenciaDeSolo')}</figcaption>
          </figure>
        {/if}

        <Field label={t('sugerir.titulo')} id={FIELD_IDS.title} bind:value={title} maxlength={200} error={fieldErrors.title} required />
        <div class="sugerir__group">
          <Combobox
            label={t('comun.artistasPrincipales')}
            id={FIELD_IDS.primary_artists}
            options={asOptions(primarySearch.found)}
            bind:value={primaryArtists}
            bind:query={primarySearch.query}
            filter={false}
            loading={primarySearch.loading}
            allowCreate
            oncreate={artistNames.check}
            placeholder={t('sugerir.buscaOEscribeUnNombre')}
            error={fieldErrors.primary_artists}
            required
          />
          {@render similarWarning('primary', primaryArtists, artistNames)}
        </div>
        <div class="sugerir__group">
          <Combobox
            label={t('comun.colaboradores')}
            options={asOptions(collaboratorSearch.found)}
            bind:value={collaborators}
            bind:query={collaboratorSearch.query}
            filter={false}
            loading={collaboratorSearch.loading}
            allowCreate
            oncreate={artistNames.check}
            placeholder={t('sugerir.buscaOEscribeUnNombre')}
            optional
          />
          {@render similarWarning('collaborators', collaborators, artistNames)}
        </div>
        <div class="sugerir__pair">
          <Select
            label={t('comun.tipo')}
            id={FIELD_IDS.release_type}
            options={typeOptions}
            bind:value={releaseType}
            hint={detectedMetadata.type ? t('sugerir.laFuenteSugiere', { tipo: detectedMetadata.type }) : undefined}
            error={fieldErrors.release_type}
          />
          <Field label={t('comun.fecha')} type="date" id={FIELD_IDS.release_date} bind:value={releaseDate} error={fieldErrors.release_date} required />
        </div>
        <div class="sugerir__pair">
          <Combobox
            label={t('comun.generos')}
            id={FIELD_IDS.genres}
            options={genreOptions}
            bind:value={genres}
            placeholder={t('sugerir.seleccionaUnoOMasValores')}
            error={fieldErrors.genres}
            required
          />
          <Combobox
            label={t('sugerir.paises')}
            id={FIELD_IDS.countries}
            options={countryOptions}
            bind:value={countries}
            placeholder={t('sugerir.seleccionaUnoOMasValores')}
            error={fieldErrors.countries}
            required
          />
        </div>
        <div class="sugerir__group">
          <Combobox
            label={t('comun.sello')}
            id={FIELD_IDS.label}
            options={labelOptions}
            bind:value={labelValue}
            bind:query={labelSearch.query}
            filter={false}
            loading={labelSearch.loading}
            single
            allowCreate
            oncreate={labelNames.check}
            placeholder={t('sugerir.seleccionaOEscribeUnSello')}
            hint={t('sugerir.siEsAutoeditadoEligeIndependiente')}
            error={fieldErrors.label}
            required
          />
          {@render similarWarning('label', labelValue, labelNames)}
        </div>
        <div
          class="sugerir__radar"
          id={FIELD_IDS.radar}
          role="group"
          tabindex="-1"
          aria-labelledby="radar-label"
          aria-describedby={fieldErrors.radar ? 'radar-hint radar-error' : 'radar-hint'}
        >
          <span class="sugerir__radar-label" id="radar-label">{t('comun.radar')}</span>
          <div class="sugerir__radar-box" class:sugerir__radar-box--error={!!fieldErrors.radar}>
            <RadarPips bind:value={radar} spine={false} onchange={onRadar} />
            <div class="sugerir__radar-chart" aria-hidden="true"><RadarVisual valores={radar} /></div>
          </div>
          <p class="sugerir__radar-hint" id="radar-hint">{t('sugerir.comoSuenaDel1Al5')}</p>
          {#if fieldErrors.radar}<p class="sugerir__radar-error" id="radar-error">{fieldErrors.radar}</p>{/if}
        </div>
      {:else if step === 3}
        <Textarea
          label={isAdmin ? t('sugerir.observacionDelCambio') : t('sugerir.notaParaElEquipo')}
          id="team-note"
          bind:value={teamNote}
          rows={6}
          maxlength={3000}
          hint={isAdmin
            ? t('sugerir.quedaEnElHistorialDelEstudio')
            : t('sugerir.contextoCreditosOCualquierDatoQue')}
          optional
        />
      {:else}
        <p class="sugerir__lead">{editingSubmitted ? t('sugerir.revisaLosCambiosLaPropuestaSigue') : submitLead(role)}</p>
        <section class="sugerir__summary" aria-labelledby="summary-source">
          <header>
            <h3 id="summary-source">{t('sugerir.fuente')}</h3>
            <Button variant="link" size="sm" onclick={() => goToStep(1)}>{t('comun.editar')}<span class="sr-only"> {t('sugerir.laFuente')}</span></Button>
          </header>
          <p class="sugerir__source-link"><a href={sourceUrl} target="_blank" rel="noopener noreferrer">{sourceUrl}</a></p>
        </section>
        <section class="sugerir__summary" aria-labelledby="summary-data">
          <header>
            <h3 id="summary-data">{t('sugerir.datos')}</h3>
            <Button variant="link" size="sm" onclick={() => goToStep(2)}>{t('comun.editar')}<span class="sr-only"> {t('sugerir.losDatos')}</span></Button>
          </header>
          <div class="sugerir__summary-body">
            {#if detectedMetadata.cover_url}
              <div class="sugerir__summary-cover">
                <Cover src={String(detectedMetadata.cover_url)} alt="" radius="sm" loading="eager" />
              </div>
            {/if}
            <dl>
              {@render summaryRow(t('sugerir.titulo'), title.trim())}
              {@render summaryRow(t('comun.artistasPrincipales'), list(primaryArtists))}
              {@render summaryRow(t('comun.colaboradores'), list(collaborators))}
              {@render summaryRow(t('comun.tipo'), typeLabel)}
              {@render summaryRow(t('comun.fecha'), releaseDate)}
              {@render summaryRow(t('comun.generos'), list(genres.map(nombreGenero)))}
              {@render summaryRow(t('sugerir.paises'), list(countries.map(nombrePais)))}
              {@render summaryRow(t('comun.sello'), nombreSello(label))}
              {@render summaryRow(t('comun.radar'), radarLine, t('sugerir.sinMarcar'))}
            </dl>
          </div>
        </section>
        <section class="sugerir__summary" aria-labelledby="summary-note">
          <header>
            <h3 id="summary-note">{isAdmin ? t('sugerir.observacion') : t('sugerir.nota')}</h3>
            <Button variant="link" size="sm" onclick={() => goToStep(3)}>{t('comun.editar')}<span class="sr-only"> {isAdmin ? t('sugerir.laObservacion') : t('sugerir.laNota')}</span></Button>
          </header>
          <p class="sugerir__note" class:sugerir__empty={!teamNote.trim()}>{teamNote.trim() || (isAdmin ? t('sugerir.altaDesdeSugerir') : t('sugerir.sinNota'))}</p>
        </section>
      {/if}

      {#if saved}<Notice tone="success">{saved}</Notice>{/if}

      <div class="sugerir__actions">
        {#if step > 1}
          <Button variant="secondary" size="form" icon="chevron-izquierda" onclick={atras} disabled={!!busy}>{t('comun.atras')}</Button>
        {/if}
        {#if step > 1 && canSaveDraft}
          <Button variant="ghost" size="form" class="sugerir__save" loading={busy === 'save'} disabled={busy === 'submit'} onclick={guardar}>
            {busy === 'save' ? t('sugerir.guardando') : t('sugerir.guardarBorrador')}
          </Button>
        {/if}
        {#if step === 1}
          <Button type="submit" size="form" class="sugerir__primary" loading={detectionState === 'loading'} disabled={!!busy} iconEnd={sourceUnchanged ? 'chevron-derecha' : undefined}>
            {#if detectionState === 'loading'}{t('sugerir.leyendo')}{:else if sourceUnchanged && duplicate}{t('sugerir.continuarIgualmente')}{:else if sourceUnchanged}{t('sugerir.continuar')}{:else}{t('sugerir.detectar')}{/if}
          </Button>
        {:else if step < 4}
          <Button type="submit" size="form" class="sugerir__primary" iconEnd="chevron-derecha" disabled={!!busy}>{t('sugerir.continuar')}</Button>
        {:else}
          <Button type="submit" size="form" class="sugerir__primary" loading={busy === 'submit'} disabled={busy === 'save' || !roleLoaded}>
            {busy === 'submit' ? (isAdmin ? t('sugerir.creando') : t('comun.enviando')) : editingSubmitted ? t('sugerir.guardarYReenviar') : submitLabel(role)}
          </Button>
        {/if}
      </div>
    </form>
  {/if}
</FormPanel>
</AccesoPagina>

<style>
  /* Progreso: cuatro barritas, como el onboarding (U30). Sobre el título aunque vaya después en el DOM. */
  .sugerir__steps {
    display: flex;
    gap: var(--space-2);
    order: -1;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .sugerir__steps li {
    width: var(--space-6);
    height: var(--space-1);
    border-radius: var(--radius-xs);
    background: var(--color-linea-fuerte);
    transition: background var(--motion-base) ease;
  }
  .sugerir__steps li.is-done,
  .sugerir__steps li.is-current { background: var(--color-acento); }

  .sugerir__form {
    display: grid;
    gap: var(--space-5);
  }
  .sugerir__step-title {
    margin: 0;
    color: var(--color-texto);
    font-size: var(--text-lg);
    font-weight: 700;
    line-height: 1.2;
  }
  .sugerir__step-title:focus { outline: none; }
  .sugerir__lead { margin: calc(-1 * var(--space-3)) 0 0; color: var(--color-texto-medio); font-size: var(--text-sm); line-height: 1.5; }
  .sugerir__pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-5) var(--space-4);
    align-items: start;
  }

  .sugerir__evidence {
    display: grid;
    grid-template-columns: var(--sugerir-evidence) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-base);
    background: var(--color-superficie-1);
    --sugerir-evidence: calc(var(--space-8) + var(--space-7));
  }
  /* Un campo y sus avisos de nombres parecidos. */
  .sugerir__group { display: grid; gap: var(--space-3); }
  .sugerir__radar { display: grid; gap: var(--space-2); border-radius: var(--radius-sm); }
  .sugerir__radar:focus { outline: none; }
  .sugerir__radar-label { color: var(--color-texto-alto); font-size: var(--text-sm); font-weight: 600; }
  .sugerir__radar-box {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4) var(--space-5);
    padding: var(--space-4);
    border: 1px solid var(--color-linea);
    border-radius: var(--radius-sm);
  }
  .sugerir__radar-box--error { border-color: var(--color-danger-texto); }
  /* Las letras del pentágono salen del dibujo: margen para que no se corten. */
  .sugerir__radar-chart { width: var(--tool-editor-radar); }
  .sugerir__radar-chart :global(svg) { overflow: visible; }
  .sugerir__radar-hint,
  .sugerir__radar-error { margin: 0; color: var(--color-texto-tenue); font-size: var(--text-2xs); line-height: 1.45; }
  .sugerir__radar-error { color: var(--color-danger-texto); }

  .sugerir__evidence figcaption { color: var(--color-texto-tenue); font-size: var(--text-2xs); line-height: 1.45; }

  .sugerir__summary {
    display: grid;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-linea-sutil);
  }
  .sugerir__summary header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .sugerir__summary h3 { margin: 0; color: var(--color-texto-alto); font-size: var(--text-sm); font-weight: 700; }
  .sugerir__summary-body { display: grid; grid-template-columns: var(--sugerir-evidence) minmax(0, 1fr); gap: var(--space-4); align-items: start; --sugerir-evidence: calc(var(--space-8) + var(--space-7)); }
  .sugerir__summary-body:not(:has(.sugerir__summary-cover)) { grid-template-columns: minmax(0, 1fr); }
  .sugerir__summary dl { display: grid; gap: var(--space-2); margin: 0; }
  .sugerir__row { display: grid; grid-template-columns: minmax(0, 11rem) minmax(0, 1fr); gap: var(--space-3); font-size: var(--text-sm); line-height: 1.45; }
  .sugerir__row dt { color: var(--color-texto-tenue); }
  .sugerir__row dd { margin: 0; color: var(--color-texto); overflow-wrap: anywhere; }
  .sugerir__source-link, .sugerir__note { margin: 0; font-size: var(--text-sm); line-height: 1.5; overflow-wrap: anywhere; white-space: pre-line; }
  .sugerir__source-link a { color: var(--color-acento); }
  .sugerir__empty { color: var(--color-texto-tenue) !important; }

  .sugerir__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-linea-sutil);
  }
  .sugerir__actions :global(.sugerir__save) { margin-left: auto; }
  .sugerir__actions :global(.sugerir__primary) { margin-left: auto; }
  .sugerir__actions :global(.sugerir__save + .sugerir__primary) { margin-left: 0; }

  .sugerir__gate,
  .sugerir__done {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
  }
  .sugerir__gate h2,
  .sugerir__done h2 { margin: 0; font-size: var(--text-lg); }
  .sugerir__gate p,
  .sugerir__done p { margin: 0; color: var(--color-texto-medio); line-height: 1.5; }
  .sugerir__gate-actions { display: flex; flex-wrap: wrap; gap: var(--space-3); margin-top: var(--space-2); }

  /* Propuesta ya tomada por el equipo (U19): solo para mirar. */
  .sugerir__locked { display: grid; gap: var(--space-4); }
  .sugerir__locked-title { margin: 0; color: var(--color-texto); font-size: var(--text-md); font-weight: 700; overflow-wrap: anywhere; }
  .sugerir__done-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--target-touch);
    height: var(--target-touch);
    border-radius: var(--radius-pill);
    background: var(--color-acento-dim);
    color: var(--color-acento);
  }

  @media (max-width: 679px) {
    .sugerir__pair { grid-template-columns: minmax(0, 1fr); }
    .sugerir__row { grid-template-columns: minmax(0, 1fr); gap: 0; }
    /* Atrás y la acción principal comparten la última línea; guardar va encima. */
    .sugerir__actions :global(.sugerir__save) { order: -1; flex-basis: 100%; margin-left: 0; }
    .sugerir__actions :global(.sugerir__primary) { flex: 1 1 auto; }
  }
</style>
