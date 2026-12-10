/**
 * Runtime types for `nexrad-level-2-data` 3.0.2, which decodes NEXRAD Level II
 * archives and real-time chunks.
 *
 * @remarks
 * The project's `.planning/NEXRAD-schema.json` describes a JSON-serialized
 * Message 31 radial. These declarations describe the objects returned in
 * memory, including typed byte arrays.
 *
 * @see {@link https://www.roc.noaa.gov/public-documents/icds/2620002AA.pdf | NOAA RDA/RPG interface specification}, §3.2.4.17 (Message 31) and §3.2.4.12 (VCP).
 */
declare module "nexrad-level-2-data" {
  /**
   * One Message 31 radar moment sampled along a single radial. The moment name
   * determines the physical units of the gate values.
   */
  export interface HighResData {
    /** `"D"` identifies a moment data block. */
    block_type: string;
    /**
     * Recombination code. `0` means none, `1` combines adjacent azimuths, `2`
     * combines range gates, and `3` combines both.
     */
    control_flags: number;
    /** Width of each encoded gate value in bits, either 8 or 16. */
    data_size: number;
    /**
     * Slant distance in km from the radar to the center of the first range
     * gate.
     */
    first_gate: number;
    /** Number of range gates declared in the block (0–65,535). */
    gate_count: number;
    /**
     * Distance in km between adjacent gate centers along the beam. Gate `i` is
     * centered at `first_gate + i * gate_size`, with `i` starting at zero.
     */
    gate_size: number;
    /**
     * Decoded samples in order of increasing range. A complete block contains
     * `gate_count` entries. Raw codes `0` (below threshold) and `1` (range
     * folded) both become `null`. Serializing to JSON also converts nonfinite
     * numbers to `null`.
     */
    moment_data: (null | number)[];
    /**
     * Three-character moment identifier. `"REF"` is reflectivity, `"VEL"` is
     * radial velocity, `"SW "` is spectrum width (including the trailing
     * space), `"ZDR"` is differential reflectivity, `"PHI"` is differential
     * phase, and `"RHO"` is the copolar correlation coefficient.
     */
    name: string;
    /**
     * Encoded offset used in `(raw - offset) / scale`. The decoder has already
     * applied this conversion to the gate values.
     */
    offset: number;
    /** Range-folding threshold in dB, scaled by the decoder. */
    rf_threshold: number;
    /**
     * Divisor in `(raw - offset) / scale`. The samples in `moment_data`
     * already include this scaling.
     */
    scale: number;
    /**
     * Signal-to-noise ratio (SNR) threshold as returned by 3.0.2, which reads
     * the field as unsigned and divides by 1,000.
     */
    snr_threshold: number;
    /**
     * Four reserved bytes. `JSON.stringify` represents a `Uint8Array` with keys
     * `"0"` through `"3"` and a Node.js `Buffer` as
     * `{ type: "Buffer", data: [...] }`.
     */
    spare: Uint8Array;
  }

  /**
   * Range-ordered gate values from a legacy Message 1 radial. For Doppler
   * velocity, numbers are in m/s. Raw codes `0` (below threshold) and `1`
   * (range folded) both decode to `null`.
   */
  type LegacyMomentData = (null | number)[];

  /**
   * Console-compatible destination for parser diagnostics. A custom logger
   * supplies `log`, `warn`, and `error`.
   */
  type RadarLogger = Pick<Console, "error" | "log" | "warn">;

  /** Options for decoding Level II archive or chunk bytes. */
  export interface ParserOptions {
    /**
     * Destination for parser diagnostics. Omit to use `console`, or pass
     * `false` to silence them.
     */
    logger?: false | RadarLogger;
  }

  /**
   * Decoded record for one radial, as returned by `getHeader(scan)`. Message
   * 31 records can include volume, elevation, and radial constants plus any of
   * six measured moments. A radial can contain only a subset of those blocks.
   */
  export interface MessageHeader {
    /**
     * Azimuth indexing code. `0` disables indexing. Divide a documented nonzero
     * code by 100 to obtain the indexing increment in degrees.
     */
    aim?: number;
    /** Commanded azimuth spacing code. `1` selects 0.5° and `2` selects 1°. */
    ars?: number;
    /** Recorded beam bearing in degrees clockwise from true north. */
    azimuth: number;
    /**
     * Message 31 payload compression code. `0` means uncompressed, `1` bzip2,
     * `2` zlib, and `3` is reserved.
     */
    compress_idx?: number;
    /** Cut sector number, documented as 0 through 3. */
    cut?: number;
    /**
     * Declared number of data blocks in this radial, including both constants
     * and moments.
     */
    dcount?: number;
    /**
     * Elevation constants for the sweep. In 3.0.2 the parser reads `"ELV"` but
     * looks up `"ELE"` when attaching the block, so this property can be
     * absent.
     */
    elevation?: Elevation;
    /** Recorded beam tilt above horizontal in degrees. */
    elevation_angle: number;
    /** One-based sweep number within the volume (1–255). */
    elevation_number: number;
    /** Four-character radar site identifier in the Message 31 header. */
    id?: string;
    /** UTC collection day (1–65,535). Day 1 is January 1, 1970. */
    julian_date: number;
    /**
     * Collection time in milliseconds since UTC midnight. The parser accepts up
     * to 86,401,000 to allow for a leap second.
     */
    mseconds: number;
    /** Differential phase (`"PHI"`) in degrees. */
    phi?: HighResData;
    /**
     * Radial constants (`"RAD"`) for this beam, including noise levels and the
     * Nyquist velocity.
     */
    radial?: Radial;
    /**
     * Uncompressed radial length in bytes, including the Message 31 data
     * header.
     */
    radial_length?: number;
    /** One-based sequence number of this radial within the sweep (1–65,535). */
    radial_number?: number;
    /** Reflectivity (`"REF"`) in dBZ. */
    reflect?: HighResData;
    /**
     * Copolar correlation coefficient (`"RHO"`), a dimensionless measurement.
     */
    rho?: HighResData;
    /**
     * Radial status code. `0` begins a sweep, `1` continues it, `2` ends it,
     * `3` begins a volume, `4` ends a volume, and `5` begins its final sweep.
     * Bit `0x80` flags bad data.
     */
    rs?: number;
    /**
     * Spot blanking flags. Masks `0x01`, `0x02`, and `0x04` apply to the
     * radial, sweep, and volume, respectively.
     */
    rsbs?: number;
    /** Spare byte for alignment. */
    sp?: number;
    /**
     * Doppler spectrum width (`"SW "`) in m/s. The decoder retains the trailing
     * space in the block name.
     */
    spectrum?: HighResData;
    /**
     * Mean Doppler velocity (`"VEL"`) along the beam in m/s. Negative values
     * indicate motion toward the radar.
     */
    velocity?: HighResData;
    /**
     * Volume-wide constants (`"VOL"`), including the radar location and the
     * scan pattern.
     */
    volume?: Volume;
    /** Differential reflectivity (`"ZDR"`) in dB. */
    zdr?: HighResData;
  }

  /** Message 31 elevation constants for the current sweep (`"ELV"`). */
  export interface Elevation {
    /**
     * Raw atmospheric attenuation field, read as an unsigned 16-bit integer by
     * 3.0.2.
     */
    atmos: number;
    /** `"R"` identifies a constant data block. */
    block_type: string;
    /** Reflectivity calibration constant for this elevation in dB. */
    calibration: number;
    /** `"ELV"` identifies the elevation constants. */
    name: string;
    /** Block size in bytes. */
    size: number;
  }

  /** Message 31 constants for one radial (`"RAD"`). */
  export interface Radial {
    /** `"R"` identifies a constant data block. */
    block_type: string;
    /**
     * Horizontal reflectivity calibration in dBZ when the block revision
     * supplies it.
     */
    horizontal_calibration: number;
    /** Horizontal receiver channel noise level in dBm. */
    horizontal_noise_level: number;
    /** `"RAD"` identifies the radial constants. */
    name: string;
    /**
     * Encoded Nyquist velocity in hundredths of a meter per second. Divide by
     * 100 to obtain m/s.
     */
    nyquist_velocity: number;
    /** Unsigned 16-bit field containing radial processing flags. */
    radial_flags: number;
    /** Block size in bytes. */
    size: number;
    /** Unambiguous range in km, already scaled by the decoder. */
    unambiguous_range: number;
    /**
     * Vertical reflectivity calibration in dBZ when the block revision supplies
     * it.
     */
    vertical_calibration: number;
    /** Vertical receiver channel noise level in dBm. */
    vertical_noise_level: number;
  }

  /** Message 31 constants shared across the volume scan (`"VOL"`). */
  export interface Volume {
    /** `"R"` identifies a constant data block. */
    block_type: string;
    /** Volume reflectivity calibration in dB. */
    calibration: number;
    /** Initial system differential phase in degrees. */
    differential_phase: number;
    /** System differential reflectivity calibration in dB. */
    differential_reflectivity: number;
    /**
     * Radar site elevation in meters above mean sea level. The wire field is
     * signed, but 3.0.2 reads it as unsigned, so a below-sea-level site can
     * appear as a large positive value.
     */
    elevation: number;
    /** Antenna feedhorn height above ground in meters. */
    feedhorn_height: number;
    /** Radar site latitude in decimal degrees. */
    latitude: number;
    /** Radar site longitude in decimal degrees. */
    longitude: number;
    /** `"VOL"` identifies the volume constants. */
    name: string;
    /** Unsigned 16-bit field containing volume processing status flags. */
    processing_status: number;
    /** Block size in bytes. */
    size: number;
    /** Horizontal transmitter power in kW. */
    tx_horizontal: number;
    /** Vertical transmitter power in kW. */
    tx_vertical: number;
    /** Major version of the volume constant block. */
    version_major: number;
    /** Minor version of the volume constant block. */
    version_minor: number;
    /**
     * Number identifying the Volume Coverage Pattern (VCP) used for this scan.
     */
    volume_coverage_pattern: number;
    /**
     * Raw encoded differential reflectivity (ZDR) bias estimate. Zero means
     * unavailable.
     */
    zdr_bias_estimate: number;
  }

  /**
   * Archive II file header. The parser returns an empty object for chunks
   * without a recognized header.
   */
  export type Header = {
    /**
     * Four-character identifier of the radar site that produced the archive.
     */
    ICAO?: string;
    /** Volume start time in milliseconds since UTC midnight. */
    milliseconds?: number;
    /** UTC day of the volume start, counting January 1, 1970 as day 1. */
    modified_julian_date?: number;
    /**
     * Original 24 header bytes, including the archive identifier and site ID.
     */
    raw?: Uint8Array;
    /** Two characters immediately after the `"AR2V00"` or `"ARCHIV"` prefix. */
    version?: string;
  };

  /**
   * Alias for the Archive II file {@link Header} exposed by the radar instance.
   */
  export type FileHeader = Header;

  /**
   * Envelope and payload of the last Volume Coverage Pattern (VCP) message
   * decoded from the input. A chunk without a VCP message yields an empty
   * object.
   */
  export interface Vcp {
    /** Channel byte from the message header. */
    channel?: number;
    /** Sequence number assigned to the message. */
    id_sequence?: number;
    /** UTC day the message was generated, with day 1 on January 1, 1970. */
    message_julian_date?: number;
    /** Time the message was generated, in milliseconds since UTC midnight. */
    message_mseconds?: number;
    /** Message length in 16-bit halfwords, including the message header. */
    message_size?: number;
    /**
     * `5` carries a pattern from the radar data acquisition system to the radar
     * product generator. `7` carries one in the opposite direction.
     */
    message_type?: 5 | 7;
    /**
     * Decoded VCP payload describing the pattern and its individual elevation
     * cuts.
     */
    record?: VcpRecord;
    /** Total number of segments in the message. */
    segment_count?: number;
    /** One-based position of this segment within the message. */
    segment_number?: number;
  }

  /**
   * Volume Coverage Pattern payload from a type 5 or 7 message. Each elevation
   * cut specifies how the radar collects data at one antenna tilt.
   */
  export interface VcpRecord {
    /** Clutter map group number assigned to the pattern. */
    clutter_number: number;
    /**
     * Cut definitions indexed by one-based elevation number. Index 0 is empty.
     */
    elevations: (undefined | VcpElevation)[];
    /** Size of the VCP payload in 16-bit halfwords. */
    message_size: number;
    /** Declared number of elevation cuts in one complete volume scan. */
    num_elevations: number;
    /** Numeric identifier of the scan pattern. */
    pattern_number: number;
    /**
     * Pattern type code. `2` identifies a sequence of constant-elevation cuts.
     */
    pattern_type: number;
    /**
     * Transmitted pulse length. The parser maps code `2` to `"short"` and other
     * values to `"Long"`.
     */
    pulse_width: "Long" | "short";
    /** Reserved four-byte field preceding the VCP sequencing word. */
    reserved1: number;
    /** Reserved two-byte field following the supplemental data word. */
    reserved2: number;
    /**
     * Decoded flags and limits governing this pattern in a sequence of VCPs.
     */
    vcp_sequencing: VcpSequencing;
    /** Supplemental scan modes and counts decoded for this volume. */
    vcp_supplemental: VcpSupplemental;
    /**
     * Doppler velocity increment in m/s. The decoder returns `0.5` for code `2`
     * and `1` otherwise.
     */
    velocity_resolution: number;
    /** Version number of this VCP definition. */
    version: number;
  }

  /** Counts and flags decoded from the VCP sequencing word. */
  export interface VcpSequencing {
    /** Number of elevation cuts in the truncated pattern (bits 0–4). */
    elevations: number;
    /**
     * Maximum number of supplemental low-level SAILS cuts permitted by the
     * sequence (0–3).
     */
    max_sails_cuts: number;
    /** Whether this VCP belongs to an active sequence. */
    sequence_active: boolean;
    /**
     * Whether the active sequence uses a shortened set of elevation cuts for
     * this VCP.
     */
    truncated_vcp: boolean;
  }

  /**
   * Pattern-wide flags and counts for supplemental low-elevation scans and
   * multi-PRF dealiasing.
   */
  export interface VcpSupplemental {
    /** Whether the pattern contains a supplemental base tilt. */
    base_tilt_vcp: boolean;
    /** Whether the pattern uses the multi-PRF dealiasing algorithm (MPDA). */
    mpda_vcp: boolean;
    /**
     * Whether the pattern includes a Mid-Volume Rescan of Low-Level Elevations
     * (MRLE).
     */
    mrle_vcp: boolean;
    /** Number of supplemental base tilts in the pattern. */
    number_base_tilts: number;
    /** Number of MRLE cuts in the pattern. */
    number_mrle_cuts: number;
    /** Number of SAILS cuts in the pattern. */
    number_sails_cuts: number;
    /**
     * Whether the pattern includes Supplemental Adaptive Intra-Volume Low-Level
     * Scan (SAILS) cuts.
     */
    sails_vcp: boolean;
  }

  /**
   * Commanded settings for one elevation cut in a VCP. The six moment
   * thresholds are raw unsigned 16-bit readings in 3.0.2. To recover dB,
   * interpret each as a signed 16-bit integer and divide by 8.
   */
  export interface VcpElevation {
    /**
     * Commanded antenna rotation rate in degrees per second, including its
     * sign.
     */
    azimuth_rate: number;
    /**
     * Transmitter phase configuration code. `0` selects constant phase, `1`
     * random phase, and `2` SZ2 phase.
     */
    channel_config: number;
    /**
     * Raw SNR threshold for the copolar correlation coefficient, in encoded
     * eighths of a dB.
     */
    cor_coeff_threshold: number;
    /** Raw SNR threshold for differential phase, in encoded eighths of a dB. */
    diff_ph_threshold: number;
    /**
     * Raw SNR threshold for differential reflectivity, in encoded eighths of a
     * dB.
     */
    diff_ref_threshold: number;
    /** Elevation correction added to the commanded cut angle, in degrees. */
    ebc_angle: number;
    /** Clockwise starting azimuth of Doppler sector 1, in degrees. */
    edge_angle_s1: number;
    /** Clockwise starting azimuth of Doppler sector 2, in degrees. */
    edge_angle_s2: number;
    /** Clockwise starting azimuth of Doppler sector 3, in degrees. */
    edge_angle_s3: number;
    /** Commanded antenna tilt for this cut, in degrees. */
    elevation_angle: number;
    /** Pulse repetition frequency (PRF) number for Doppler sector 1. */
    prf_num_s1: number;
    /** Pulse repetition frequency (PRF) number for Doppler sector 2. */
    prf_num_s2: number;
    /** Pulse repetition frequency (PRF) number for Doppler sector 3. */
    prf_num_s3: number;
    /** Number of Doppler pulses per radial in sector 1. */
    prf_pulse_s1: number;
    /** Number of Doppler pulses per radial in sector 2. */
    prf_pulse_s2: number;
    /** Number of Doppler pulses per radial in sector 3. */
    prf_pulse_s3: number;
    /** Raw SNR threshold for reflectivity, in encoded eighths of a dB. */
    ref_threshold: number;
    /** Reserved halfword at the end of this cut's definition. */
    reserved: number;
    /** Resolution and range flags decoded for this cut. */
    super_res_control: {
      /** Range control for dual-polarization moments. */
      dual_pol: {
        /** Whether dual-polarization moments extend to 300 km. */
        "300km": boolean;
      };
      /** Super-resolution sampling and Doppler range flags. */
      super_res: {
        /** Whether Doppler measurements extend to 300 km. */
        "300km": boolean;
        /** Whether the radar samples at 0.5° azimuth intervals. */
        halfDegreeAzimuth: boolean;
        /** Whether the reflectivity range gates are spaced 0.25 km apart. */
        quarterKm: boolean;
      };
    };
    /** Supplemental scanning flags and sequence numbers for this cut. */
    supplemental_data: {
      /** Whether this cut is a supplemental base tilt. */
      base_tilt_cut: boolean;
      /** Whether this cut uses multi-PRF dealiasing. */
      mpda_cut: boolean;
      /**
       * Whether this cut is part of a mid-volume rescan of low-level
       * elevations.
       */
      mrle_cut: boolean;
      /** Position of this cut in the MRLE sequence, when active. */
      mrle_sequence: number;
      /** Whether this cut is a supplemental SAILS low-level scan. */
      sails_cut: boolean;
      /** Position of this cut in the SAILS sequence, when active. */
      sails_sequence: number;
    };
    /**
     * Pulse repetition frequency (PRF) number for surveillance data collection.
     */
    surv_prf_number: number;
    /** Number of surveillance pulses transmitted per radial. */
    surv_prf_pulse: number;
    /**
     * Raw SNR threshold for Doppler spectrum width, in encoded eighths of a dB.
     */
    sw_threshold: number;
    /** Raw SNR threshold for radial velocity, in encoded eighths of a dB. */
    vel_threshold: number;
    /**
     * Waveform code for this cut. `1` is surveillance, `2` and `3` are Doppler
     * with and without ambiguity resolution, `4` is batch, and `5` is staggered
     * pulse pair.
     */
    waveform_type: number;
  }

  /**
   * Parser output for an archive or chunk, with radials grouped by elevation
   * number.
   */
  export interface ParsedData {
    /**
     * Sparse outer array indexed by one-based elevation number. Each populated
     * entry holds that sweep's radials in input order, starting at index 0.
     */
    data: (
      | {
          /**
           * Decoded header, constants, and available moment data for this
           * radial.
           */
          record: MessageHeader;
        }[]
      | undefined
    )[];
    /**
     * Gap flag reported by the parser. Version 3.0.2 sets it for every
     * processed Message 31, including complete radials.
     */
    hasGaps: boolean;
    /** Archive header fields, empty when the input chunk has no file header. */
    header: Header;
    /**
     * Whether a record parsing error stopped decoding before the end of the
     * input.
     */
    isTruncated: boolean;
    /** Last decoded VCP message, empty when the input contains none. */
    vcp: Vcp;
  }

  /**
   * Decoded data plus the selection and resolved options used to construct a
   * radar instance from parsed chunks.
   */
  interface RadarData extends ParsedData {
    /** One-based sweep number selected for the data accessors. */
    elevation: number;
    /** Resolved options carried forward when combining chunks. */
    options: {
      /**
       * Effective diagnostic logger, including a silent logger when logging was
       * disabled.
       */
      logger: RadarLogger;
    };
  }

  /**
   * A decoded radar instance or a nested array of instances accepted by
   * `combineData`.
   */
  type RadarChunk = Level2Radar | readonly RadarChunk[];

  /**
   * Decodes NEXRAD Level II archives and chunks and provides access to the
   * radials in a selected elevation sweep.
   *
   * @remarks
   * Elevation numbers start at 1. Within a sweep, the `scan` argument is a
   * zero-based radial index. Omitting it from a moment getter returns one entry
   * per radial in the same order as `getAzimuth()`.
   *
   * @example
   * ```ts
   * const radar = new Level2Radar(bytes);
   * for (const elevation of radar.listElevations()) {
   *   radar.setElevation(elevation);
   *   for (const radial of radar.getHeader()) {
   *     const firstGateDbz = radial.reflect?.moment_data?.[0];
   *     if (firstGateDbz != null) console.log(radial.azimuth, firstGateDbz);
   *   }
   * }
   * ```
   */
  export default class Level2Radar {
    /**
     * Decoded radial messages grouped by one-based elevation number, in input
     * order within each sweep.
     */
    data: RadarData["data"];
    /**
     * Currently selected one-based elevation number. A newly parsed archive or
     * chunk starts at 1.
     */
    elevation: number;
    /**
     * Parser gap flag. Version 3.0.2 sets this for every processed Message 31,
     * even when the sweep is complete.
     */
    hasGaps: boolean;
    /**
     * Archive II file header. A chunk without that header yields an empty
     * object.
     */
    header: FileHeader;
    /**
     * Whether decoding stopped early after a record parsing error. Previously
     * decoded radials remain available.
     */
    isTruncated: boolean;
    /** Resolved parser options, including the logger used for diagnostics. */
    options: RadarData["options"];
    /**
     * Volume Coverage Pattern (VCP) message associated with the data. Its
     * fields can be absent in a chunk.
     */
    vcp: RadarData["vcp"];
    /**
     * Decodes a complete archive or one real-time chunk and selects elevation
     * 1.
     *
     * @param file - Raw Level II bytes, optionally compressed. A Node.js
     * `Buffer` is also accepted.
     * @param options - Parser diagnostics configuration.
     * @throws If the archive cannot be decompressed.
     */
    constructor(file: Uint8Array, options?: ParserOptions);
    /**
     * Constructs a radar instance from previously decoded state, preserving the
     * selected elevation and parser options.
     *
     * @param file - Parsed state in the form used by `combineData`.
     * @throws If the supplied object lacks the required data, header, or VCP.
     */
    constructor(file: RadarData);
    /**
     * Combines decoded chunks into one radar volume. Radials are appended per
     * elevation in argument order, including duplicates. Later chunks take
     * precedence for overlapping header, VCP, and option fields. Gap and
     * truncation flags propagate from any chunk.
     *
     * @param data - Related chunks in acquisition order, individually or in
     * arrays nested up to 50 levels.
     * @returns A radar instance containing the combined radials and metadata.
     */
    static combineData(...data: RadarChunk[]): Level2Radar;
    /**
     * Reads the beam bearings for the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns Azimuths in degrees clockwise from true north, in radial order.
     * @throws If the selected elevation has no data.
     */
    getAzimuth(scan?: undefined): number[];
    /**
     * Reads the beam bearing of one radial in the selected sweep.
     *
     * @param scan - Zero-based radial index within the selected elevation.
     * @returns The azimuth in degrees clockwise from true north.
     * @throws If the elevation, radial, or azimuth is missing.
     */
    getAzimuth(scan: number): number;
    /**
     * Reads all decoded radial records in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns The radial records in the same order as `getAzimuth()`.
     * @throws If the selected elevation has no data.
     */
    getHeader(scan?: undefined): MessageHeader[];
    /**
     * Reads one radial record with its timing, pointing angles, and available
     * data blocks.
     *
     * @param scan - Zero-based radial index within the selected elevation.
     * @returns The decoded radial record.
     * @throws If the elevation, radial, or record is missing.
     */
    getHeader(scan: number): MessageHeader;
    /**
     * Reads the copolar correlation coefficient for every radial in the selected
     * sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with dimensionless gate values, or
     * `undefined` where the moment is absent.
     * @throws If the selected elevation has no data.
     */
    getHighresCorrelationCoefficient(
      scan?: undefined,
    ): (HighResData | undefined)[];
    /**
     * Attempts to read the copolar correlation coefficient for one radial. Version
     * 3.0.2 looks up an unset instance property, `this.scan`, so this overload
     * throws. Use `getHeader(scan).rho` or index the array from the no-argument
     * overload.
     *
     * @param scan - Zero-based radial index supplied by the caller.
     * @throws Whenever called on a standard 3.0.2 instance.
     */
    getHighresCorrelationCoefficient(scan: number): never;
    /**
     * Reads differential phase for every radial in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with gate values in degrees, or
     * `undefined` where the moment is absent.
     * @throws If the selected elevation has no data.
     */
    getHighresDiffPhase(scan?: undefined): (HighResData | undefined)[];
    /**
     * Attempts to read differential phase for one radial. Version 3.0.2 looks
     * up an unset instance property, `this.scan`, so this overload throws. Use
     * `getHeader(scan).phi` or index the array from the no-argument overload.
     *
     * @param scan - Zero-based radial index supplied by the caller.
     * @throws Whenever called on a standard 3.0.2 instance.
     */
    getHighresDiffPhase(scan: number): never;
    /**
     * Reads differential reflectivity for every radial in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with gate values in dB, or `undefined`
     * where the moment is absent.
     * @throws If the selected elevation has no data.
     */
    getHighresDiffReflectivity(scan?: undefined): (HighResData | undefined)[];
    /**
     * Attempts to read differential reflectivity for one radial. Version 3.0.2
     * looks up an unset instance property, `this.scan`, so this overload
     * throws. Use `getHeader(scan).zdr` or index the array from the no-argument
     * overload.
     *
     * @param scan - Zero-based radial index supplied by the caller.
     * @throws Whenever called on a standard 3.0.2 instance.
     */
    getHighresDiffReflectivity(scan: number): never;
    /**
     * Reads reflectivity for every radial in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with gate values in dBZ, or `undefined`
     * where the moment is absent. Legacy Message 1 records supply bare arrays
     * of decoded gate values.
     * @throws If the selected elevation has no data.
     */
    getHighresReflectivity(scan?: undefined): (HighResData | undefined)[];
    /**
     * Reads reflectivity for one radial in the selected sweep.
     *
     * @param scan - Zero-based radial index within the selected elevation.
     * @returns A Message 31 reflectivity block with gate values in dBZ. Legacy
     * Message 1 records return a bare gate array.
     * @throws If the elevation, radial, or reflectivity data is missing.
     */
    getHighresReflectivity(scan: number): HighResData;
    /**
     * Reads Doppler spectrum width for every radial in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with gate values in m/s, or `undefined`
     * where the moment is absent.
     * @throws If the selected elevation has no data.
     */
    getHighresSpectrum(scan?: undefined): (HighResData | undefined)[];
    /**
     * Reads Doppler spectrum width for one radial in the selected sweep.
     *
     * @param scan - Zero-based radial index within the selected elevation.
     * @returns The spectrum width block with gate values in m/s.
     * @throws If the elevation, radial, or Doppler spectrum width data is
     * missing.
     */
    getHighresSpectrum(scan: number): HighResData;
    /**
     * Reads radial velocity for every radial in the selected sweep.
     *
     * @param scan - Omit or pass `undefined` to select all radials.
     * @returns One entry per radial, with gate values in m/s, or `undefined`
     * where the moment is absent. Legacy Message 1 records supply bare arrays
     * of decoded gate values.
     * @throws If the selected elevation has no data.
     */
    getHighresVelocity(
      scan?: undefined,
    ): (HighResData | LegacyMomentData | undefined)[];
    /**
     * Reads radial velocity for one radial in the selected sweep.
     *
     * @param scan - Zero-based radial index within the selected elevation.
     * @returns A Message 31 velocity block or legacy Message 1 gate array in
     * m/s, or `undefined` if velocity is absent.
     * @throws If the elevation, radial, or reflectivity data is missing.
     */
    getHighresVelocity(
      scan: number,
    ): HighResData | LegacyMomentData | undefined;
    /**
     * Counts the radials available in the selected sweep.
     *
     * @returns The length of the selected elevation's radial array.
     * @throws If the selected elevation has no data.
     */
    getScans(): number;
    /**
     * Lists the sweeps that contain decoded radial data.
     *
     * @returns Populated one-based elevation numbers in ascending order.
     */
    listElevations(): number[];
    /**
     * Selects the sweep used by subsequent data accessors. The selection is
     * checked when data is read.
     *
     * @param elevation - One-based sweep number, as returned by
     * `listElevations()`.
     */
    setElevation(elevation: number): void;
  }
}
