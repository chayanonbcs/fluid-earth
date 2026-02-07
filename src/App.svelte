<script>
  import { onDestroy, onMount } from 'svelte';
  import Hash, { HashAppState } from './Hash.svelte';
  import Navbar from './Navbar.svelte';
  import Drawer from './Drawer.svelte';
  import Menu from './Menu.svelte';
  import Starfield from './Starfield.svelte';
  import Kiosk from './Kiosk.svelte';

  import About from './menus/About.svelte';
  import Datasets from './menus/Datasets.svelte';
  import TimeMachine from './menus/TimeMachine.svelte';
  import Locations from './menus/Locations.svelte';
  import Projections from './menus/Projections.svelte';
  import DeveloperOnlyTools from './menus/DeveloperOnlyTools.svelte';
  import Feedback from './menus/Feedback.svelte';

  import Map from './map/Map.svelte';
  import projections from './map/projections/';

  import Queries from './overlays/Queries.svelte';
  import Widgets from './overlays/Widgets.svelte';
  import Loading from './overlays/Loading.svelte';
  import Surface from './overlays/Surface.svelte';

  import { GriddedDataset, ParticleDataset } from './datasets.js';
  import { randlon, randlat } from './math.js';
  import { simplify, translate } from './smode.js';
  import { currentDate, mobile } from './stores.js';
  import { getUnitFromDial } from './units.js';
  import { fetchPreloadedJson } from './utility.js';
  import { isInIframe, sendToParent, createIframeAPIHandler, initIframeAPI } from './iframe-api.js';

  import Help from 'carbon-icons-svelte/lib/Help.svelte';
  import Location from 'carbon-icons-svelte/lib/Location.svelte';
  import ChartLineSmooth from 'carbon-icons-svelte/lib/ChartLineSmooth.svelte';
  import Calendar from 'carbon-icons-svelte/lib/Calendar.svelte';
  import ChoroplethMap from 'carbon-icons-svelte/lib/ChoroplethMap.svelte';
  import RequestQuote from 'carbon-icons-svelte/lib/RequestQuote.svelte';
  import Debug from 'carbon-icons-svelte/lib/Debug.svelte';

  export let gDatasets;
  export let pDatasets;

  const minZoom = 0.375;
  const maxZoom = 50;

  const minLat = -90;
  const maxLat = 90;
  const minLong = -360;
  const maxLong = 360;

  let hash = new HashAppState(gDatasets, pDatasets, minZoom, maxZoom);

  let openedMenu = null;
  let drawerOpen = false;

  let simplifiedMode = hash.smode ?? true;
  // Auto-enable kiosk mode when in iframe (hides some UI for cleaner embedding)
  let kioskMode = hash.kmode ?? (isInIframe() ? true : false);

  let griddedDataset
    = hash.gdata
    ?? gDatasets.find(d => d.name === 'temperature at 2 m above ground')
    ?? gDatasets[0];
  let displayedGriddedDataset = griddedDataset;

  let particleDataset
    = hash.pdata
    ?? pDatasets.find(d => d.name === 'wind at 10 m above ground')
    ?? pDatasets[0];
  let displayedParticleDataset = particleDataset;

  let timeDataset = getTimeDataset(griddedDataset, particleDataset);
  let displayedTimeDataset = timeDataset;

  let date = hash.date ?? ((__production__ || !__using_local_data_files__)
    ? griddedDataset.closestValidDate($currentDate)
    : griddedDataset.end);
  let anchorDate = date;
  let displayedDate = date;

  // Default to wall map (equirectangular) projection
  let projection = hash.proj ?? projections.EQUIRECTANGULAR;
  let forwardProjectionFunction = projection.function;
  let inverseProjectionFunction = projection.function.invert;
  let canvasRatio = 1;

  let centerLongitude = hash.lon ?? 100; // Thailand longitude (Bangkok area)
  let centerLatitude = hash.lat ?? 15; // Thailand latitude (Bangkok area)
  let zoom = hash.zoom ?? 10; // Zoomed in to show only Thailand

  let vectorData = { objects: {} };
  let vectorColors = {};
  let administrativeLevel = 'provinces'; // 'provinces', 'districts', or 'subdistricts'
  let vectorDataLoading = false;

  let griddedData = griddedDataset.emptyData;
  let griddedName = griddedDataset.name;
  let griddedColormap = griddedDataset.colormap;
  let griddedDomain = griddedDataset.domain;
  let griddedScale = griddedDataset.scale;
  let griddedUnit = griddedDataset.unit;

  let particleData = particleDataset.emptyData;
  let particleName = particleDataset.name;
  let particlesPaused = false;
  let particleLifetime = particleDataset.particleLifetime;
  let particleCount = particleDataset.particleCount;
  let particleDisplay = particleDataset.particleDisplay;

  let utc = false;
  let pins = hash.pins ?? [];
  let cursor = null;

  $: portraitBasedZoom = $mobile;

  $: menus = [
    { name: 'Help & About', icon: Help },
    { name: 'Datasets', icon: ChartLineSmooth },
    { name: 'Time Machine', icon: Calendar },
    { name: 'Projections', icon: ChoroplethMap },
    kioskMode ? null : { name: 'Markers', icon: Location },
    kioskMode ? null : { name: 'Feedback', icon: RequestQuote },
    __production__ ? null : { name: 'Developer-Only Tools', icon: Debug },
  ].filter(m => m !== null);

  $: applyMode(simplifiedMode);

  $: anchorDate = date;
  $: timeDataset = getTimeDataset(griddedDataset, particleDataset);
  $: fixDate(timeDataset);

  $: hideParticlesIfTooFar(date);
  $: updateDataAndVariables(griddedDataset, particleDataset, date);

  function applyMode(simplifiedMode) {
    let dataset = displayedGriddedDataset;

    dataset = simplifiedMode ? simplify(dataset) : dataset;
    griddedName = dataset.name;
    griddedDomain = dataset.domain;
    griddedScale = dataset.scale;
    griddedColormap = dataset.colormap;

    dataset = displayedParticleDataset;
    particleName = simplifiedMode ? translate(dataset.name) : dataset.name;
  }

  function getTimeDataset(griddedDataset, particleDataset) {
    return griddedDataset === GriddedDataset.none
        && particleDataset !== particleDataset.none
        ? particleDataset
        : griddedDataset;
  }

  function fixDate(timeDataset) {
    let valid = timeDataset.closestValidDate(anchorDate);
    if (date.getTime() !== valid.getTime())
      date = valid;
  }

  function hideParticlesIfTooFar(date) {
    if (!particleDataset.isCloseDate(date))
      particleDataset = ParticleDataset.none;
  }

  let controller = new AbortController();
  let timesCalled = 0;

  async function updateDataAndVariables(griddedDataset, particleDataset, date) {
    // ignore the call to this once on initial page load
    if (timesCalled < 1) { timesCalled++; return; }

    controller.abort();
    controller = new AbortController();
    let { signal } = controller;

    let datasets = [griddedDataset, particleDataset];
    let data = await Promise.all(datasets.map(d => getData(d, date, signal)));
    if (!data[0] || !data[1]) return;

    if (griddedData !== data[0]) griddedData = data[0];
    if (particleData !== data[1]) particleData = data[1];

    if (griddedDataset !== displayedGriddedDataset) {
      displayedGriddedDataset = griddedDataset;

      let dataset = simplifiedMode ? simplify(griddedDataset) : griddedDataset;
      griddedName = dataset.name;
      griddedDomain = dataset.domain;
      griddedScale = dataset.scale;
      griddedColormap = dataset.colormap;
      griddedUnit = getUnitFromDial(dataset.unit);
    }

    if (particleDataset !== displayedParticleDataset) {
      displayedParticleDataset = particleDataset;

      let dataset = particleDataset;
      particleName = simplifiedMode ? translate(dataset.name) : dataset.name;
      particleLifetime = dataset.particleLifetime;
      particleCount = dataset.particleCount;
      particleDisplay = dataset.particleDisplay;
    }

    if (displayedDate.getTime() !== date.getTime())
      displayedDate = date;

    if (displayedTimeDataset !== timeDataset)
      displayedTimeDataset = timeDataset;
  }

  async function getData(dataset, date, signal) {
    try {
      return await dataset.fetchData(date, signal);
    } catch(e) {
      if (e.name === 'AbortError') return false;
      console.error(e);
      return dataset.emptyData;
    }
  }

  // load the initial data manually, outside of Svelte reactive bindings

  griddedDataset.fetchData(date, controller.signal)
    .then(data => griddedData = data)

  particleDataset.fetchData(date, controller.signal)
    .then(data => particleData = data)

  fetchVectorData().then(fadeSplashScreen);

  async function fetchVectorData() {
    try {
      // Determine which file to load based on administrative level
      const fileMap = {
        'provinces': '/geojson/provinces.json',
        'districts': '/geojson/districts.json',
        'subdistricts': '/geojson/subdistricts.json',
      };
      
      const filePath = fileMap[administrativeLevel] || fileMap['provinces'];
      
      // Load Thailand GeoJSON using regular fetch (not preloaded)
      const response = await fetch(filePath);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      vectorData = await response.json();
      
      // Set up colors for all features
      // IMPORTANT: The naming logic here must match the naming logic in background.js
      vectorColors = {};
      if (vectorData.type === 'FeatureCollection' && vectorData.features) {
        // Set a default color for all features based on administrative level
        for (let i = 0; i < vectorData.features.length; i++) {
          const feature = vectorData.features[i];
          let name;
          if (administrativeLevel === 'provinces') {
            name = feature.properties?.pro_en || feature.properties?.pro_th || feature.id || `feature_${i}`;
          } else if (administrativeLevel === 'districts') {
            // Use amp_code or combine pro_en + amp_en to ensure uniqueness
            // Districts can have the same name in different provinces
            const ampName = feature.properties?.amp_en || feature.properties?.amp_th || '';
            const proName = feature.properties?.pro_en || '';
            const ampCode = feature.properties?.amp_code || '';
            // Use code if available, otherwise combine province + district name
            name = ampCode || (proName && ampName ? `${proName}_${ampName}` : ampName) || feature.id || `feature_${i}`;
          } else if (administrativeLevel === 'subdistricts') {
            // Use tam_code or combine pro_en + amp_en + tam_en to ensure uniqueness
            const tamName = feature.properties?.tam_en || feature.properties?.tam_th || '';
            const ampName = feature.properties?.amp_en || '';
            const proName = feature.properties?.pro_en || '';
            const tamCode = feature.properties?.tam_code || '';
            // Use code if available, otherwise combine all names
            name = tamCode || (proName && ampName && tamName ? `${proName}_${ampName}_${tamName}` : tamName) || feature.id || `feature_${i}`;
          } else {
            name = feature.id || feature.properties?.name || `feature_${i}`;
          }
          vectorColors[name] = [0, 0, 0, 0.8]; // Black with slight transparency
        }
        console.log(`Loaded ${vectorData.features.length} ${administrativeLevel}, set ${Object.keys(vectorColors).length} colors`);
      } else {
        throw new Error('Invalid GeoJSON format');
      }
    } catch (e) {
      console.warn('Failed to load GeoJSON, falling back to TopoJSON:', e);
      // Fallback to original TopoJSON if GeoJSON loading fails
      try {
        vectorData = await fetchPreloadedJson('/tera/topology.json.br');
        vectorColors = {
          ne_50m_coastline: [255, 255, 255, 1],
          ne_50m_lakes: [255, 255, 255, 1],
          ne_50m_rivers_lake_centerlines: [255, 255, 255, 0.5],
          ne_50m_graticules_10: [255, 255, 255, 0.1],
        };
      } catch (e2) {
        console.error('Failed to load vector data:', e2);
        vectorData = { objects: {} };
        vectorColors = {};
      }
    }
  }

  // Function to change administrative level
  async function changeAdministrativeLevel(level) {
    console.log('[changeAdministrativeLevel] Called with level:', level);
    console.log('[changeAdministrativeLevel] Current administrativeLevel:', administrativeLevel);
    console.log('[changeAdministrativeLevel] vectorDataLoading:', vectorDataLoading);
    
    // Don't check if level === administrativeLevel because bind:group already updated it
    // The reactive statement ensures we only call this when the level actually changes
    if (vectorDataLoading) {
      console.log('[changeAdministrativeLevel] Already loading, skipping');
      return;
    }
    
    vectorDataLoading = true;
    console.log('[changeAdministrativeLevel] Starting load...');
    
    try {
      // Store the new data in temporary variables first
      let newVectorData;
      let newVectorColors = {};
      
      // Determine which file to load based on administrative level
      const fileMap = {
        'provinces': '/geojson/provinces.json',
        'districts': '/geojson/districts.json',
        'subdistricts': '/geojson/subdistricts.json',
      };
      
      const filePath = fileMap[level] || fileMap['provinces'];
      console.log('[changeAdministrativeLevel] Loading file:', filePath);
      
      // Load Thailand GeoJSON using regular fetch (not preloaded)
      const response = await fetch(filePath);
      console.log('[changeAdministrativeLevel] Fetch response status:', response.status, response.ok);
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      newVectorData = await response.json();
      console.log('[changeAdministrativeLevel] Loaded GeoJSON, type:', newVectorData.type);
      console.log('[changeAdministrativeLevel] Features count:', newVectorData.features?.length);
      
      // Set up colors for all features
      if (newVectorData.type === 'FeatureCollection' && newVectorData.features) {
        for (let i = 0; i < newVectorData.features.length; i++) {
          const feature = newVectorData.features[i];
          let name;
          if (level === 'provinces') {
            name = feature.properties?.pro_en || feature.properties?.pro_th || feature.id || `feature_${i}`;
          } else if (level === 'districts') {
            // Use amp_code or combine pro_en + amp_en to ensure uniqueness
            // Districts can have the same name in different provinces
            const ampName = feature.properties?.amp_en || feature.properties?.amp_th || '';
            const proName = feature.properties?.pro_en || '';
            const ampCode = feature.properties?.amp_code || '';
            // Use code if available, otherwise combine province + district name
            name = ampCode || (proName && ampName ? `${proName}_${ampName}` : ampName) || feature.id || `feature_${i}`;
          } else if (level === 'subdistricts') {
            // Use tam_code or combine pro_en + amp_en + tam_en to ensure uniqueness
            const tamName = feature.properties?.tam_en || feature.properties?.tam_th || '';
            const ampName = feature.properties?.amp_en || '';
            const proName = feature.properties?.pro_en || '';
            const tamCode = feature.properties?.tam_code || '';
            // Use code if available, otherwise combine all names
            name = tamCode || (proName && ampName && tamName ? `${proName}_${ampName}_${tamName}` : tamName) || feature.id || `feature_${i}`;
          } else {
            name = feature.id || feature.properties?.name || `feature_${i}`;
          }
          newVectorColors[name] = [0, 0, 0, 0.8]; // Black with slight transparency
        }
        console.log(`[changeAdministrativeLevel] Loaded ${newVectorData.features.length} ${level}, set ${Object.keys(newVectorColors).length} colors`);
        console.log('[changeAdministrativeLevel] Sample color keys:', Object.keys(newVectorColors).slice(0, 5));
      }
      
      // Update both at once to trigger reactivity
      console.log('[changeAdministrativeLevel] Updating vectorData and vectorColors...');
      console.log('[changeAdministrativeLevel] Old vectorData type:', vectorData?.type);
      console.log('[changeAdministrativeLevel] New vectorData type:', newVectorData?.type);
      
      vectorData = newVectorData;
      vectorColors = newVectorColors;
      
      console.log('[changeAdministrativeLevel] Updated vectorData, new type:', vectorData?.type);
      console.log('[changeAdministrativeLevel] Updated vectorColors, count:', Object.keys(vectorColors).length);
    } catch (e) {
      console.error('[changeAdministrativeLevel] Failed to load GeoJSON:', e);
    } finally {
      vectorDataLoading = false;
      console.log('[changeAdministrativeLevel] Load complete, vectorDataLoading set to false');
    }
  }

  // Watch for changes to administrativeLevel and reload data
  let previousAdministrativeLevel = administrativeLevel;
  $: {
    console.log('[Reactive] administrativeLevel changed:', administrativeLevel);
    console.log('[Reactive] previousAdministrativeLevel:', previousAdministrativeLevel);
    console.log('[Reactive] vectorDataLoading:', vectorDataLoading);
    
    if (administrativeLevel !== previousAdministrativeLevel && !vectorDataLoading) {
      console.log('[Reactive] Triggering changeAdministrativeLevel...');
      previousAdministrativeLevel = administrativeLevel;
      changeAdministrativeLevel(administrativeLevel);
    } else {
      console.log('[Reactive] Skipping - either same level or loading');
    }
  }

  function fadeSplashScreen() {
    const splashElement = document.getElementById('splash');
    if (!splashElement) return;

    splashElement.classList.add('faded');
    setTimeout(
      () => splashElement.remove(),
      1000 * parseFloat(getComputedStyle(splashElement)['transitionDuration'])
    );
    
    // Initialize iframe API after app is loaded
    if (isInIframe()) {
      initIframeAPI();
    }
  }

  // Iframe API integration
  let iframeCleanup = null;
  let isUpdatingFromParent = false;
  let lastSentState = {
    dataset: null,
    date: null,
    view: null,
    projection: null,
    administrativeLevel: null,
  };
  
  // Set up iframe API handler (non-reactive to avoid cycles)
  onMount(() => {
    if (isInIframe() && gDatasets) {
      console.log('[App.svelte] Setting up iframe API handler');
      console.log('[App.svelte] Available datasets:', gDatasets.map(d => d.name));
      iframeCleanup = createIframeAPIHandler({
        onSetDataset: (datasetName) => {
          console.log('[App.svelte] onSetDataset called with:', datasetName);
          isUpdatingFromParent = true;
          // Try exact match first
          let dataset = gDatasets.find(d => d.name === datasetName);
          
          // If not found, try case-insensitive match
          if (!dataset) {
            dataset = gDatasets.find(d => d.name.toLowerCase() === datasetName.toLowerCase());
          }
          
          // If still not found, try partial match (for convenience)
          if (!dataset) {
            const lowerName = datasetName.toLowerCase();
            dataset = gDatasets.find(d => d.name.toLowerCase().includes(lowerName) || lowerName.includes(d.name.toLowerCase()));
          }
          
          if (dataset) {
            console.log('[App.svelte] ✅ Found dataset, setting griddedDataset:', dataset.name);
            griddedDataset = dataset;
          } else {
            console.warn('[App.svelte] ⚠️ Dataset not found:', datasetName);
            console.log('[App.svelte] Available datasets:', gDatasets.map(d => d.name));
            console.log('[App.svelte] 💡 Tip: Dataset names must match exactly (case-sensitive)');
          }
          setTimeout(() => { isUpdatingFromParent = false; }, 0);
        },
        onSetDate: (newDate) => {
          isUpdatingFromParent = true;
          // Use current timeDataset value to avoid reactive cycle
          const currentTimeDataset = getTimeDataset(griddedDataset, particleDataset);
          date = currentTimeDataset.closestValidDate(newDate);
          setTimeout(() => { isUpdatingFromParent = false; }, 0);
        },
        onSetView: ({ center, zoom: newZoom }) => {
          isUpdatingFromParent = true;
          if (center) {
            if (typeof center.lat === 'number') centerLatitude = center.lat;
            if (typeof center.lon === 'number') centerLongitude = center.lon;
          }
          if (typeof newZoom === 'number') {
            zoom = newZoom;
          }
          setTimeout(() => { isUpdatingFromParent = false; }, 0);
        },
        onSetProjection: (projectionName) => {
          isUpdatingFromParent = true;
          const proj = Object.values(projections).find(p => 
            p.name.toLowerCase().replace(/\s+/g, '-') === projectionName.toLowerCase()
          );
          if (proj) {
            projection = proj;
          }
          setTimeout(() => { isUpdatingFromParent = false; }, 0);
        },
        onSetAdministrativeLevel: (level) => {
          isUpdatingFromParent = true;
          changeAdministrativeLevel(level);
          setTimeout(() => { isUpdatingFromParent = false; }, 0);
        },
      });
    }
  });

  // Send state changes to parent (only when not updating from parent)
  $: if (isInIframe() && griddedDataset && !isUpdatingFromParent) {
    const datasetName = griddedDataset.name;
    if (lastSentState.dataset !== datasetName) {
      lastSentState.dataset = datasetName;
      sendToParent({
        type: 'datasetChanged',
        dataset: datasetName,
      });
    }
  }

  $: if (isInIframe() && date && !isUpdatingFromParent) {
    const dateStr = date.toISOString();
    if (lastSentState.date !== dateStr) {
      lastSentState.date = dateStr;
      sendToParent({
        type: 'dateChanged',
        date: dateStr,
      });
    }
  }

  $: if (isInIframe() && !isUpdatingFromParent) {
    const viewState = `${centerLatitude},${centerLongitude},${zoom}`;
    if (lastSentState.view !== viewState) {
      lastSentState.view = viewState;
      sendToParent({
        type: 'viewChanged',
        center: { lat: centerLatitude, lon: centerLongitude },
        zoom: zoom,
      });
    }
  }

  $: if (isInIframe() && projection && !isUpdatingFromParent) {
    const projName = projection.name.toLowerCase().replace(/\s+/g, '-');
    if (lastSentState.projection !== projName) {
      lastSentState.projection = projName;
      sendToParent({
        type: 'projectionChanged',
        projection: projName,
      });
    }
  }

  $: if (isInIframe() && administrativeLevel && !isUpdatingFromParent) {
    if (lastSentState.administrativeLevel !== administrativeLevel) {
      lastSentState.administrativeLevel = administrativeLevel;
      sendToParent({
        type: 'administrativeLevelChanged',
        level: administrativeLevel,
      });
    }
  }

  // Cleanup on component destroy
  onDestroy(() => {
    if (iframeCleanup) iframeCleanup();
  });
</script>

<div class="wrapper">
<Hash
  bind:date
  bind:griddedDataset
  bind:particleDataset
  bind:projection
  bind:centerLatitude
  bind:centerLongitude
  bind:zoom
  bind:simplifiedMode
  bind:kioskMode
  bind:pins
  {gDatasets}
  {pDatasets}
  {minZoom}
  {maxZoom}
/>
{#if !isInIframe()}
  <Navbar
    {menus}
    bind:openedMenu
    bind:drawerOpen
  />
  <Drawer
    {menus}
    bind:openedMenu
    bind:drawerOpen
    {kioskMode}
  />
{/if}
<Menu bind:openedMenu menuName="Help & About">
  <About
    {kioskMode}
  />
</Menu>
<Menu bind:openedMenu menuName="Datasets" bind:simplifiedMode>
  <Datasets
    {date}
    {gDatasets}
    {pDatasets}
    bind:griddedDataset
    bind:particleDataset
    {simplifiedMode}
  />
</Menu>
<Menu bind:openedMenu menuName="Time Machine">
  <TimeMachine
    bind:date
    bind:particleDataset
    {utc}
    {timeDataset}
  />
</Menu>
<Menu bind:openedMenu menuName="Projections">
  <Projections
    bind:projection
    bind:centerLongitude
    bind:centerLatitude
    bind:zoom
  />
  <details>
    <summary><h2>Administrative Boundaries</h2></summary>
    <p>Select the administrative level to display on the map:</p>
    <label>
      <input type="radio" bind:group={administrativeLevel} value="provinces">
      Provinces
    </label>
    <label>
      <input type="radio" bind:group={administrativeLevel} value="districts">
      Districts
    </label>
    <label>
      <input type="radio" bind:group={administrativeLevel} value="subdistricts">
      Subdistricts
    </label>
    {#if vectorDataLoading}
      <p>Loading...</p>
    {/if}
  </details>
</Menu>
{#if !kioskMode}
  <Menu bind:openedMenu menuName="Markers">
    <Locations
      bind:centerLongitude
      bind:centerLatitude
      bind:zoom
      bind:pins
      {griddedData}
      {griddedUnit}
    />
  </Menu>
  <Menu bind:openedMenu menuName="Feedback">
    <Feedback
    />
  </Menu>
{/if}
<!-- svelte-ignore missing-declaration -->
{#if !__production__}
  <Menu bind:openedMenu menuName="Developer-Only Tools">
    <DeveloperOnlyTools
      bind:centerLatitude
      bind:centerLongitude
      {gDatasets}
      {pDatasets}
      bind:griddedDataset
      bind:particleDataset
      bind:griddedColormap
      bind:projection
    />
  </Menu>
{/if}
<main>
  <Map
    {projection}
    {centerLongitude}
    {centerLatitude}
    {zoom}
    {portraitBasedZoom}
    {griddedData}
    {griddedColormap}
    {griddedDomain}
    {griddedScale}
    {particleData}
    {particlesPaused}
    {particleLifetime}
    {particleCount}
    {particleDisplay}
    {vectorData}
    {vectorColors}
    bind:forwardProjectionFunction
    bind:inverseProjectionFunction
    bind:canvasRatio
  >
    <svelte:fragment slot="background">
      <Starfield hidden={!projection.starfield} />
    </svelte:fragment>
    <Surface
      {minZoom}
      {maxZoom}
      bind:centerLongitude
      bind:centerLatitude
      bind:zoom
      {portraitBasedZoom}
      {canvasRatio}
      {inverseProjectionFunction}
      bind:pins
      bind:cursor
      {kioskMode}
    />
    <Queries
      bind:pins
      {cursor}
      {forwardProjectionFunction}
      {griddedName}
      {griddedData}
      {griddedUnit}
      {griddedDomain}
      {griddedScale}
      {griddedColormap}
      {vectorData}
      {administrativeLevel}
      {kioskMode}
    />
    <Loading />
    {#if !isInIframe()}
      <Widgets
        bind:openedMenu
        {displayedDate}
        {displayedTimeDataset}
        bind:utc
        bind:centerLatitude
        bind:centerLongitude
        bind:zoom
        {minZoom}
        {maxZoom}
        {griddedName}
        {griddedColormap}
        {griddedDomain}
        {griddedScale}
        {griddedData}
        bind:griddedUnit
        {particleName}
        {particleDisplay}
        bind:particlesPaused
        {simplifiedMode}
        {kioskMode}
      />
    {/if}
  </Map>
</main>
</div>
<Kiosk {kioskMode} />

<style>
  div.wrapper {
    flex: 1;
    display: flex;
    flex-direction: row;
    position: relative;
  }

  main {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
</style>
