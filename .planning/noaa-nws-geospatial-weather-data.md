# NOAA and NWS geospatial weather data findings

Updated November 14, 2026.

## Recommendation

**MRMS GRIB2 is the best overall radar data source for this project if the goal is to own the data pipeline, retain numeric values, choose the rendering, and avoid stitching individual radar sites together.**

That recommendation needs one qualification:

- MRMS GRIB2 is the best overall **data source**.
- It is not the easiest **browser display source**.
- GRIB2 is a compressed scientific raster format, not an image, GeoJSON response, WMS layer, or XYZ tile set.
- A display-only implementation is faster with the official NWS time-enabled radar `ImageServer` or NCEP OpenGeo WMS.
- A durable implementation with custom colors, projections, value lookup, derived products, and reliable frame timestamps should ingest MRMS GRIB2 and produce web-ready artifacts.

The practical decision is therefore:

- Use **MRMS GRIB2** when numeric radar data and rendering control matter.
- Use **NWS WMS or ImageServer** when the immediate requirement is to display official radar imagery.
- Use **NEXRAD Level II** only when individual-radar base measurements and full elevation volumes are required.
- Use **NEXRAD Level III** when a specific individual-radar product is required and processing an entire Level II volume would be unnecessary.

## Current project context

The existing radar panels request Iowa State Mesonet WMS images centered on a selected coordinate:

- The current panel requests `nexrad-n0q`.
- The animated panel requests `nexrad-n0q-wmst`.
- Requests use `EPSG:4326` and a location-centered bounding box.
- The animation constructs ten nominal five-minute frames in the browser.
- The UI renders 600 by 600 images and adds state, country, and road geometry separately.
- Experimental panels use a D3 `geoSatellite` projection.

Consequences:

- The app currently depends on a non-NOAA display service even though the source radar data ultimately comes from NEXRAD.
- The client predicts frame timestamps instead of discovering the actual available radar times.
- A rectangular WMS response can align with the current identity/equirectangular presentation, but it cannot be placed directly onto a perspective `geoSatellite` projection without reprojection or raster warping.
- MRMS would let the application use the real data timestamp embedded in the product rather than infer one from the current clock.

## MRMS

MRMS means **Multi-Radar/Multi-Sensor System**. NOAA developed it to combine radar observations with additional environmental data and automated quality-control algorithms. It produces more than 100 operational products used for severe weather, precipitation, hydrology, aviation, transportation, and numerical weather prediction.

Official sources:

- [NOAA/NSSL MRMS overview](https://www.nssl.noaa.gov/projects/mrms/)
- [Operational MRMS GRIB2 product table](https://www.nssl.noaa.gov/projects/mrms/operational/tables.php)
- [Operational MRMS data access](https://www.nssl.noaa.gov/projects/mrms/MRMS_data.php)
- [NOAA MRMS public-cloud dataset](https://registry.opendata.aws/noaa-mrms-pds/)

### Why MRMS is the best overall radar choice

- It combines data from multiple radars onto a common geographic grid.
- It eliminates most of the work required to select nearby radar sites and reconcile overlapping coverage.
- It applies automated quality control.
- It provides national or regional mosaics instead of only radar-centered polar volumes.
- Core products update on an approximately two-minute cycle.
- The common grid is much easier to crop, sample, reproject, color, and tile than raw NEXRAD radial data.
- Products include reflectivity, precipitation rate and accumulation, precipitation classification, echo tops, rotation tracks, hail-related fields, vertically integrated products, and quality indexes.
- The values remain available as data rather than being baked into NOAA's colors.

MRMS is not merely a visual composite. It is a family of gridded scientific products. The application can render the same grid differently for light and dark themes, select thresholds, inspect the value at a point, generate contours, or derive additional products.

### Quality-control nuance

Not every MRMS product name means the same level of quality control. Product selection matters.

- `ReflectivityAtLowestAltitude` is the normal first candidate for a ground-oriented radar display.
- `MergedReflectivityAtLowestAltitude` is explicitly described by NOAA as non-quality-controlled.
- `MergedReflectivityQCComposite` is a quality-controlled composite-reflectivity mosaic.
- `RadarQualityIndex` provides a separate quality field.
- Missing, range-folded, and no-coverage values have product-specific sentinel values and must not be rendered as real meteorological values.

The broad statement that MRMS is quality-controlled is accurate at the system level, but it does not mean every directory with `Merged` in its name is the preferred quality-controlled product.

### Recommended MRMS products

#### `ReflectivityAtLowestAltitude`

- Best starting product for the familiar radar-map appearance.
- Represents the best available reflectivity at the lowest usable altitude for each grid cell.
- Updates approximately every two minutes.
- Units are dBZ.
- Better than a simple maximum-in-column composite when the intent is to show precipitation closer to the surface.

#### `MergedReflectivityQCComposite`

- Quality-controlled composite reflectivity.
- Selects strong reflectivity from the vertical column rather than only the lowest usable altitude.
- Updates approximately every two minutes.
- Units are dBZ.
- Useful for storm structure and convection.
- Can make precipitation appear more extensive or intense at the surface because elevated echoes can contribute.

#### `PrecipFlag`

- Surface precipitation classification.
- Categories include convective, stratiform, tropical, hail, and snow.
- Updates approximately every two minutes.
- Values are flags and require NOAA's current flag table.

#### `PrecipRate`

- Radar-derived precipitation rate.
- Updates approximately every two minutes.
- Units are millimeters per hour.
- Better than reflectivity when the application should communicate estimated rainfall intensity rather than raw radar return strength.

#### `RadarOnly_QPE_01H`

- Radar-only one-hour precipitation accumulation.
- Units are millimeters.
- The product is regenerated frequently even though it represents a rolling one-hour accumulation.

Longer radar-only accumulations are available for three, six, twelve, twenty-four, forty-eight, and seventy-two hours.

#### `MultiSensor_QPE_*_Pass1`

- Combines more than radar alone.
- NOAA documents approximately twenty minutes of latency for the Pass 1 accumulation products.
- Appropriate when a better precipitation estimate matters more than minimum latency.

#### `MultiSensor_QPE_*_Pass2`

- A later multi-sensor estimate with approximately one hour of latency.
- Appropriate for retrospective totals rather than a live radar animation.

#### `RadarQualityIndex`

- Indicates radar-data quality.
- Updates approximately every two minutes.
- Useful for suppressing or visually qualifying low-confidence areas.

#### Other useful MRMS products

- `LowLevelCompositeReflectivity`
- `HeightCompositeReflectivity`
- `EchoTop_18`
- `EchoTop_30`
- `EchoTop_50`
- `EchoTop_60`
- `MergedAzShear_0-2kmAGL`
- `MergedAzShear_3-6kmAGL`
- `VIL_Density`
- `SeamlessHSR`
- `SeamlessHSRHeight`
- `Model_SurfaceTemp`
- `Model_WetBulbTemp`
- `Model_0degC_Height`

### MRMS format

Operational MRMS products are distributed as gzip-compressed GRIB2 files:

```text
MRMS_<product>_<level>_<YYYYMMDD-HHMMSS>.grib2.gz
```

An official example is:

```text
MRMS_ReflectivityAtLowestAltitude_00.50_20201012-183805.grib2.gz
```

The GRIB2 message carries:

- The grid definition
- Product identity
- Units and scaling
- Valid time
- Missing and no-coverage values
- The numeric raster cells

The geographic information is therefore embedded in the scientific file, but it is not exposed as ordinary web-map tiles.

### MRMS public endpoints

Operational HTTP directory:

```text
https://mrms.ncep.noaa.gov/2D/
```

Examples:

```text
https://mrms.ncep.noaa.gov/2D/ReflectivityAtLowestAltitude/
https://mrms.ncep.noaa.gov/2D/MergedReflectivityQCComposite/
https://mrms.ncep.noaa.gov/2D/PrecipRate/
https://mrms.ncep.noaa.gov/2D/RadarOnly_QPE_01H/
```

Product directories generally contain timestamped objects and a convenience object whose name contains `latest`:

```text
MRMS_ReflectivityAtLowestAltitude.latest.grib2.gz
```

NOAA Open Data Dissemination on AWS:

```text
s3://noaa-mrms-pds/
https://noaa-mrms-pds.s3.amazonaws.com/
```

Anonymous listing:

```sh
aws s3 ls --no-sign-request s3://noaa-mrms-pds/
```

New-object notification topic:

```text
arn:aws:sns:us-east-1:123901341784:NewMRMSObject
```

The NCEP HTTP tree is the simplest source for inspecting current operational products. The NODD bucket is better suited to durable ingestion, event-driven processing, and historical access.

### MRMS limitations

- GRIB2 is not browser-native.
- A full national grid is more data than one location-centered panel needs.
- Decoding and rendering a national product on every page request would duplicate work and increase latency.
- The application must handle missing, range-folded, and no-coverage values correctly.
- Product availability and regional coverage differ.
- MRMS is focused on the United States and supported U.S. regions. It will not supply radar for the Oslo and Edinburgh experimental panels.
- A D3 satellite-perspective map requires reprojection or raster warping; the native rectangular grid cannot simply be overlaid on the SVG projection.

### Recommended MRMS architecture

Do not make every browser or page render download and decode the full operational GRIB2 file independently.

A better flow is:

```text
NOAA MRMS GRIB2
    → one ingestion process per product timestamp
    → decompress and decode
    → preserve the official valid time
    → crop or reproject
    → apply the product-specific missing-value rules
    → render an image, generate tiles, or store a queryable raster
    → cache the derived artifact
    → serve many application requests from that artifact
```

Possible outputs include:

- A transparent PNG for each application bounding box
- A Web Mercator raster for a conventional map
- XYZ tiles generated once per MRMS frame
- A Cloud-Optimized GeoTIFF
- A compact application-specific binary grid
- A set of values sampled around the selected coordinate

For the current 600 by 600 panels, a pre-rendered transparent PNG or cropped raster is sufficient. A general-purpose tile pyramid only becomes necessary if the map becomes interactive.

## NEXRAD

NEXRAD means **Next Generation Weather Radar**, sometimes stylized as **NEXt-generation RADar**. It is the U.S. network of approximately 160 Doppler weather radars jointly operated by the National Weather Service, Federal Aviation Administration, and U.S. Air Force.

The deployed radar system is the **WSR-88D**, meaning **Weather Surveillance Radar–1988 Doppler**.

Official source:

- [NOAA/NCEI NEXRAD overview](https://www.ncei.noaa.gov/products/radar/next-generation-weather-radar)

### The processing levels

The level number describes a processing stage. It is not a quality ranking, map zoom level, subscription level, or API version.

```text
Radar receiver
    → Level I raw receiver time series
    → signal processing
    → Level II base radar measurements
    → Radar Product Generator algorithms
    → Level III named products
    → applications, images, warnings, and mosaics
```

### Level I

Level I is essentially the raw receiver time-series data.

It is mainly useful for:

- Radar engineering
- Signal-processing research
- Calibration
- Algorithm development
- Reprocessing experiments

The public NOAA Level I collection is primarily selected event and case-study data, not the routine product to use in a weather application.

### Level II

Level II is the signal-processed base measurement volume from an individual radar.

Base variables include:

- Reflectivity
- Mean radial velocity
- Spectrum width
- Differential reflectivity
- Co-polar correlation coefficient
- Differential phase

Level II also includes the metadata needed to interpret those values:

- Radar identity and location
- Scan date and time
- Antenna azimuth and elevation
- Range-gate geometry
- Calibration information
- Nyquist velocity
- Volume Coverage Pattern
- Operational mode and status

Level II is radar-centric polar data, not a rectangular map image. Each elevation sweep contains radial beams divided into range gates. A volume contains multiple sweeps at different elevation angles.

Rendering Level II requires decoding the binary messages, locating each gate, choosing or combining elevation sweeps, resampling the polar data into a map projection, and applying a color scale.

Use Level II when the application needs:

- The original base moments
- Multiple elevation angles
- Three-dimensional storm structure
- Custom radar algorithms
- Maximum available detail
- Research or model input

Official source:

- [NWS Radar Operations Center Level II documentation](https://www.roc.noaa.gov/level-two-data-types.php)

### Level III

Level III products are generated by the Radar Product Generator from Level II.

Examples include:

- Base reflectivity at a selected elevation
- Base radial velocity
- Storm-relative velocity
- Composite reflectivity
- One-hour precipitation
- Storm-total precipitation
- Echo tops
- Vertically Integrated Liquid
- Hydrometeor classification
- Mesocyclone and rotation products
- Hail-related products
- VAD wind profiles

Level III is normally smaller and more purpose-specific than Level II. One file or message represents a selected product rather than the complete radar volume.

Some Level III base products have reduced resolution or quantized values, while modern digital products can retain 256 data levels and useful spatial resolution. Level III is still commonly a specialized binary format rather than GeoJSON or a ready-made PNG.

Use Level III when the application needs:

- One established radar product
- Lower processing and bandwidth than Level II
- An individual-radar product rather than a national mosaic
- NOAA's existing derived algorithms

Official sources:

- [NWS Radar Operations Center Level III documentation](https://www.roc.noaa.gov/level-three-data-types.php)
- [NOAA/NCEI Level III product descriptions](https://www.ncei.noaa.gov/products/radar/next-generation-weather-radar)

### NEXRAD public binary endpoints

Current and recent Level II from NWS NOMADS:

```text
https://nomads.ncep.noaa.gov/pub/data/nccf/radar/nexrad_level2/
```

The documented relative-path pattern is:

```text
<site>/<site>_<yyyymmdd>_<sequence>.bz2
```

Current Level III from the NWS Telecommunications Gateway:

```text
https://tgftp.nws.noaa.gov/SL.us008001/DF.of/DC.radar/
```

The documented structure is organized by product type and radar site:

```text
DC.radar/DS.<product-type>/SI.<site>/sn.<sequence>
```

Official directory documentation:

- [NWS RADAR2 and RADAR3 data streams](https://www.weather.gov/tg/radar)

### NEXRAD public-cloud endpoints

Level II archive:

```text
s3://unidata-nexrad-level2
https://unidata-nexrad-level2.s3.amazonaws.com/
```

Real-time Level II chunks:

```text
s3://unidata-nexrad-level2-chunks
```

Selected real-time Level III products:

```text
s3://unidata-nexrad-level3
https://unidata-nexrad-level3.s3.amazonaws.com/
```

Anonymous listing examples:

```sh
aws s3 ls --no-sign-request s3://unidata-nexrad-level2/
aws s3 ls --no-sign-request s3://unidata-nexrad-level3/
```

Official source:

- [Current public NEXRAD cloud resources](https://registry.opendata.aws/noaa-nexrad/)
- [NOAA NODD dataset catalog](https://www.noaa.gov/nodd/datasets)

### NEXRAD versus MRMS

- NEXRAD Level II is generally one physical radar's base measurement volume.
- NEXRAD Level III is generally one named product generated for one radar.
- MRMS consumes multiple radars and other data sources and places the result on common geographic grids.
- A nationwide or regional mosaic should normally use MRMS rather than manually stitching NEXRAD Level II volumes.
- Individual-radar velocity and full elevation structure require Level II or a suitable individual-site Level III product; a two-dimensional MRMS reflectivity mosaic cannot replace them.

## Display-ready official radar services

### NWS time-enabled base-reflectivity ImageServer

REST metadata:

```text
https://mapservices.weather.noaa.gov/eventdriven/rest/services/radar/radar_base_reflectivity_time/ImageServer?f=pjson
```

WMS capabilities:

```text
https://mapservices.weather.noaa.gov/eventdriven/services/radar/radar_base_reflectivity_time/ImageServer/WMSServer?service=WMS&request=GetCapabilities
```

This is the easiest official replacement for a time-enabled display image. It exposes georeferenced radar imagery and available times without requiring the application to decode GRIB2.

The current service reports Web Mercator, `EPSG:3857`. That works naturally with a conventional web map but not directly with the D3 `geoSatellite` perspective projection.

Latest-only ArcGIS service:

```text
https://mapservices.weather.noaa.gov/eventdriven/rest/services/radar/radar_base_reflectivity/MapServer
```

Official catalog:

- [NWS CloudGIS Web Services](https://www.weather.gov/gis/cloudgiswebservices)

### NCEP OpenGeo radar WMS

Service directory:

```text
https://opengeo.ncep.noaa.gov/geoserver/www/index.html
```

CONUS base-reflectivity mosaic capabilities:

```text
https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.3.0&request=GetCapabilities
```

Available categories include:

- CONUS, Alaska, Hawaii, Caribbean, and Guam composite radar layers
- Base-reflectivity mosaics
- Composite-reflectivity mosaics
- Precipitation type
- Individual WSR-88D super-resolution reflectivity
- Individual WSR-88D radial velocity
- Hydrometeor classification
- One-hour accumulation
- Storm-total accumulation
- Terminal Doppler Weather Radar products

Official source:

- [NCEP OpenGeo services directory](https://opengeo.ncep.noaa.gov/geoserver/www/index.html)

### `api.weather.gov/radar`

The NWS JSON API's radar endpoints provide station metadata, status, scanning strategy, and operational information. They do not contain the reflectivity or velocity data needed to draw radar.

For radar display, NWS directs developers to RIDGE2/OpenGeo, NWS OGC services, MRMS, or NODD.

Official source:

- [NWS API documentation](https://www.weather.gov/documentation/services-web-api)

## Other public NOAA and NWS geospatial products

### NWS CloudGIS

The CloudGIS catalog is the primary discovery point for official map services. Depending on the product, it exposes:

- ArcGIS REST `MapServer`
- ArcGIS REST `ImageServer`
- WMS
- WMTS where supported
- WFS
- WCS
- Legends
- Metadata

Useful product families include:

- Base reflectivity radar
- Watches, warnings, and advisories
- NDFD forecast grids
- Surface weather and ocean observations
- Local storm reports
- SPC severe-weather outlooks
- SPC mesoscale discussions
- National forecast charts
- WPC precipitation hazards and forecasts
- Tropical-cyclone tracks, cones, watches, and warnings
- MRMS and RFC precipitation estimates
- NOHRSC snow analysis
- River gauges and forecasts
- National Water Model products
- Flood-inundation maps
- Smoke, dust, ozone, and PM2.5
- HeatRisk
- Winter-weather outlooks and severity products
- Climate Prediction Center outlooks

Official catalog:

- [NWS CloudGIS Web Services](https://www.weather.gov/gis/cloudgiswebservices)

### NDFD forecast layers

The National Digital Forecast Database publishes geospatial forecast fields through WMS and WCS.

Available variables include:

- Temperature
- Apparent temperature
- Maximum and minimum temperature
- Dew point
- Relative humidity
- Twelve-hour probability of precipitation
- Precipitation amount
- Snow amount
- Sky cover
- Wind speed
- Wind direction
- Wind gust
- Combined wind speed and direction
- Wave height

Example temperature WMS:

```text
https://mapservices.weather.noaa.gov/geoserver/ndfd/temp/ows?service=WMS&version=1.3.0&request=GetCapabilities
```

Example temperature WCS:

```text
https://mapservices.weather.noaa.gov/geoserver/ndfd/temp/ows?service=WCS&version=1.1.1&request=GetCapabilities
```

Use WMS for NOAA-rendered forecast imagery. Use WCS when the application needs the actual forecast raster values.

### NWS forecast and observation API

The public API is:

```text
https://api.weather.gov
```

Point lookup:

```text
https://api.weather.gov/points/<latitude>,<longitude>
```

The point response links to:

- Twelve-hour forecast periods
- Hourly forecast periods
- Raw seven-day gridpoint data
- Nearby observation stations
- Forecast zones
- County information
- Issuing forecast office

Station observations:

```text
https://api.weather.gov/stations/<stationId>/observations
https://api.weather.gov/stations/<stationId>/observations/latest
```

The API typically defaults to GeoJSON where geometry is part of the resource. It is excellent for point forecasts, station points, zones, alerts, and observations. It is not an efficient way to retrieve a complete national forecast raster.

### Alerts

Examples:

```text
https://api.weather.gov/alerts/active
https://api.weather.gov/alerts/active?point=40.7128,-74.0060
https://api.weather.gov/alerts/active?area=NY
```

Geometry caveat:

- Short-fuse warnings such as tornado, severe thunderstorm, flash flood, and special marine warnings commonly contain explicit polygons.
- Tornado and severe-thunderstorm watches may contain geocodes without a polygon.
- Longer-duration zone-based alerts often have `geometry: null` and identify affected forecast or fire zones with UGC codes.
- A complete map implementation must resolve those zone identifiers to NWS zone geometry or use the CloudGIS warning layer.

Official sources:

- [NWS alert geolocation guide](https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf)
- [NWS alerts web service](https://www.weather.gov/documentation/services-web-alerts)

### Surface observations

CloudGIS surface observation service:

```text
https://mapservices.weather.noaa.gov/vector/rest/services/obs/surface_obs/MapServer
```

The service includes station point geometry and fields such as temperature, dew point, wind gust, pressure, visibility, sea-surface temperature, and significant wave height.

Use CloudGIS when displaying many stations. Use `api.weather.gov` when retrieving the complete current observation for one selected station.

### Severe-weather vector products

SPC severe-weather outlooks:

```text
https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/SPC_wx_outlks/MapServer
```

SPC mesoscale discussions:

```text
https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/spc_mesoscale_discussion/MapServer
```

Local storm reports:

```text
https://mapservices.weather.noaa.gov/vector/rest/services/obs/nws_local_storm_reports/MapServer
```

National forecast chart:

```text
https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/natl_fcst_wx_chart/MapServer
```

NHC tropical weather:

```text
https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer
```

These services are useful when the application needs interactive polygons, lines, points, attributes, and official NOAA styling.

### nowCOAST

nowCOAST is a NOAA GIS platform with time-enabled WMS services for:

- Radar reflectivity mosaics
- GOES satellite cloud imagery
- Surface winds
- Sea-surface temperature
- Watches, warnings, and advisories
- Weather forecasts
- Tropical-cyclone forecasts
- Ocean-model forecasts
- Water levels
- Bathymetry and coastal products

Official source:

- [NOAA nowCOAST](https://www.nauticalcharts.noaa.gov/learn/nowcoast.html)

nowCOAST is a strong display source for satellite, coastal, and ocean information. Raw GOES data from NODD provides more control but requires substantially more processing.

### NOMADS and NOAA Open Data Dissemination

NOMADS distributes operational model data, primarily as GRIB2. Its GRIB Filter can subset by bounding box, model cycle, forecast hour, variable, and vertical level.

Useful models and analyses include:

- HRRR
- GFS
- GEFS
- NAM
- RAP
- RTMA and URMA
- National Blend of Models
- National Water Model

Official source:

- [NOMADS GRIB Filter documentation](https://nomads.ncep.noaa.gov/info.php?page=gribfilter)

NOAA Open Data Dissemination publishes large NOAA datasets through public cloud object storage, including:

- GOES satellite data
- NEXRAD Level II and Level III
- MRMS
- HRRR
- GFS and GEFS
- NAM and RAP
- RTMA and URMA
- National Blend of Models
- NDFD
- National Water Model

Official source:

- [NOAA NODD dataset catalog](https://www.noaa.gov/nodd/datasets)

## Format guide

### WMTS

- Predefined map tiles.
- Best for interactive pan and zoom when the desired product, style, time handling, and projection are available.
- Usually faster than arbitrary WMS rendering.

### WMS

- Returns an image for a requested layer, bounding box, CRS, size, style, and optional time.
- Best fit for the existing fixed-size panels.
- Can be requested in tile-sized pieces but is not inherently an XYZ tile protocol.
- Values are baked into the image and cannot be recovered reliably.

### ArcGIS MapServer and ImageServer

- `export` or `exportImage` returns rendered imagery.
- `query` returns features and attributes where supported.
- `ImageServer` can expose raster catalogs, time information, pixel data, and image export.
- Useful because NWS publishes substantial official metadata through these interfaces.

### WFS and FeatureServer

- Returns points, lines, polygons, and attributes.
- Best for warnings, outlooks, storm reports, stations, fronts, and tropical tracks.
- Allows application-controlled styling and interaction.

### WCS

- Returns raster coverage values rather than only a rendered image.
- Useful for custom forecast or precipitation rendering without processing the original distribution files.

### GeoJSON

- Browser-friendly geometry and properties.
- Best for alerts, stations, zones, and point-based resources.
- Not appropriate for large, rapidly updating national numeric rasters.

### GRIB2 and netCDF

- Scientific grid formats that preserve numeric values, units, time, vertical level, and grid definition.
- Best source for custom analysis and rendering.
- Require decoding, missing-value handling, reprojection, coloring, and delivery as web-ready artifacts.

## Proposed direction for this project

### If the immediate goal is to replace Mesonet with an official display service

1. Use the NWS time-enabled base-reflectivity `ImageServer`.
2. Read the service's actual time metadata instead of manufacturing nominal five-minute timestamps.
3. Request current and historical frames with `exportImage` or WMS.
4. Continue using the current location-centered bounding box for the identity projection.
5. Keep the radar raster and geographic overlay in the same CRS.

This is the fastest path and requires the least new infrastructure.

### If the goal is the strongest long-term radar implementation

1. Use MRMS `ReflectivityAtLowestAltitude` as the initial live radar product.
2. Ingest each new official two-minute frame once.
3. Retain the GRIB2 valid time as the authoritative timestamp.
4. Decode and crop outside the page-request path.
5. Preserve the sentinel-value and quality-index semantics.
6. Generate the display artifact once and cache it.
7. Add `MergedReflectivityQCComposite`, `PrecipRate`, `PrecipFlag`, and QPE products only after the reflectivity path is correct.
8. Use the WMS service as a fallback or as a reference rendering during verification.

### If the satellite-perspective panels remain a requirement

1. Do not overlay an ordinary rectangular WMS image directly on the `geoSatellite` SVG.
2. Decode a numeric raster such as MRMS GRIB2.
3. Map every output pixel through the inverse satellite projection to a source longitude and latitude.
4. Sample the MRMS grid at that coordinate.
5. Render the reprojected raster and the D3 vector overlay using the same projection.

This is materially more work than a conventional Web Mercator or equirectangular panel, but MRMS makes it possible because the numeric grid and its geography are available.

## Final decision summary

- **Best overall radar data source:** MRMS GRIB2.
- **Best first MRMS product:** `ReflectivityAtLowestAltitude`.
- **Best quality-controlled storm-intensity product:** `MergedReflectivityQCComposite`.
- **Best current precipitation-rate product:** `PrecipRate`.
- **Best accumulated precipitation products:** `RadarOnly_QPE_*` for low latency and `MultiSensor_QPE_*` for sensor-blended estimates.
- **Best display-only integration:** NWS time-enabled radar `ImageServer` or NCEP OpenGeo WMS.
- **Best individual-radar raw source:** NEXRAD Level II.
- **Best individual-radar precomputed source:** NEXRAD Level III.
- **Best point forecast and observation source:** `api.weather.gov`.
- **Best gridded human forecast source:** NDFD WMS/WCS or raw NDFD.
- **Best satellite/coastal display source:** nowCOAST WMS.
- **Best large raw NOAA dataset catalog:** NODD.
- **Best approach for the current app:** prove the UI with official WMS, then move to a single-ingestion MRMS pipeline if custom rendering and numeric radar values are required.
