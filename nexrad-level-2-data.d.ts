declare module "nexrad-level-2-data" {
  export interface HighResData {
    block_type: string;
    control_flags: number;
    data_size: number;
    first_gate: number;
    gate_count: number;
    gate_size: number;
    moment_data: (null | number)[];
    name: string;
    offset: number;
    rf_threshold: number;
    scale: number;
    snr_threshold: number;
    spare: Uint8Array;
  }

  type RadarLogger = Pick<Console, "error" | "log" | "warn">;

  export interface ParserOptions {
    logger?: false | RadarLogger;
  }

  export interface MessageHeader {
    aim?: number;
    ars?: number;
    azimuth: number;
    compress_idx?: number;
    cut?: number;
    dcount?: number;
    elevation?: Elevation;
    elevation_angle: number;
    elevation_number: number;
    id?: string;
    julian_date: number;
    mseconds: number;
    phi?: HighResData;
    radial?: Radial;
    radial_length?: number;
    radial_number?: number;
    reflect?: HighResData;
    rho?: HighResData;
    rs?: number;
    rsbs?: number;
    sp?: number;
    spectrum?: HighResData;
    velocity?: HighResData;
    volume?: Volume;
    zdr?: HighResData;
  }

  export interface Elevation {
    atmos: number;
    block_type: string;
    calibration: number;
    name: string;
    size: number;
  }

  export interface Radial {
    block_type: string;
    horizontal_calibration: number;
    horizontal_noise_level: number;
    name: string;
    nyquist_velocity: number;
    radial_flags: number;
    size: number;
    unambiguous_range: number;
    vertical_calibration: number;
    vertical_noise_level: number;
  }

  export interface Volume {
    block_type: string;
    calibration: number;
    differential_phase: number;
    differential_reflectivity: number;
    elevation: number;
    feedhorn_height: number;
    latitude: number;
    longitude: number;
    name: string;
    processing_status: number;
    size: number;
    tx_horizontal: number;
    tx_vertical: number;
    version_major: number;
    version_minor: number;
    volume_coverage_pattern: number;
    zdr_bias_estimate: number;
  }

  export type Header = {
    ICAO?: string;
    milliseconds?: number;
    modified_julian_date?: number;
    raw?: Uint8Array;
    version?: string;
  };

  export type FileHeader = Header;

  export interface Vcp {
    channel?: number;
    id_sequence?: number;
    message_julian_date?: number;
    message_mseconds?: number;
    message_size?: number;
    message_type?: 5 | 7;
    record?: VcpRecord;
    segment_count?: number;
    segment_number?: number;
  }

  export interface VcpRecord {
    clutter_number: number;
    elevations: (undefined | VcpElevation)[];
    message_size: number;
    num_elevations: number;
    pattern_number: number;
    pattern_type: number;
    pulse_width: "Long" | "short";
    reserved1: number;
    reserved2: number;
    vcp_sequencing: VcpSequencing;
    vcp_supplemental: VcpSupplemental;
    velocity_resolution: number;
    version: number;
  }

  export interface VcpSequencing {
    elevations: number;
    max_sails_cuts: number;
    sequence_active: boolean;
    truncated_vcp: boolean;
  }

  export interface VcpSupplemental {
    base_tilt_vcp: boolean;
    mpda_vcp: boolean;
    mrle_vcp: boolean;
    number_base_tilts: number;
    number_mrle_cuts: number;
    number_sails_cuts: number;
    sails_vcp: boolean;
  }

  export interface VcpElevation {
    azimuth_rate: number;
    channel_config: number;
    cor_coeff_threshold: number;
    diff_ph_threshold: number;
    diff_ref_threshold: number;
    ebc_angle: number;
    edge_angle_s1: number;
    edge_angle_s2: number;
    edge_angle_s3: number;
    elevation_angle: number;
    prf_num_s1: number;
    prf_num_s2: number;
    prf_num_s3: number;
    prf_pulse_s1: number;
    prf_pulse_s2: number;
    prf_pulse_s3: number;
    ref_threshold: number;
    reserved: number;
    super_res_control: {
      dual_pol: { "300km": boolean };
      super_res: {
        "300km": boolean;
        halfDegreeAzimuth: boolean;
        quarterKm: boolean;
      };
    };
    supplemental_data: {
      base_tilt_cut: boolean;
      mpda_cut: boolean;
      mrle_cut: boolean;
      mrle_sequence: number;
      sails_cut: boolean;
      sails_sequence: number;
    };
    surv_prf_number: number;
    surv_prf_pulse: number;
    sw_threshold: number;
    vel_threshold: number;
    waveform_type: number;
  }

  export interface ParsedData {
    data: ({ record: MessageHeader }[] | undefined)[];
    hasGaps: boolean;
    header: Header;
    isTruncated: boolean;
    vcp: Vcp;
  }

  interface RadarData extends ParsedData {
    elevation: number;
    options: { logger: RadarLogger };
  }

  type RadarChunk = Level2Radar | readonly RadarChunk[];

  export default class Level2Radar {
    data: RadarData["data"];
    elevation: number;
    hasGaps: boolean;
    header: FileHeader;
    isTruncated: boolean;
    options: RadarData["options"];
    vcp: RadarData["vcp"];
    constructor(file: Uint8Array, options?: ParserOptions);
    constructor(file: RadarData);
    static combineData(...data: RadarChunk[]): Level2Radar;
    getAzimuth(scan?: undefined): number[];
    getAzimuth(scan: number): number;
    getHeader(scan?: undefined): MessageHeader[];
    getHeader(scan: number): MessageHeader;
    getHighresCorrelationCoefficient(
      scan?: undefined,
    ): (HighResData | undefined)[];
    getHighresCorrelationCoefficient(scan: number): never;
    getHighresDiffPhase(scan?: undefined): (HighResData | undefined)[];
    getHighresDiffPhase(scan: number): never;
    getHighresDiffReflectivity(scan?: undefined): (HighResData | undefined)[];
    getHighresDiffReflectivity(scan: number): never;
    getHighresReflectivity(scan?: undefined): (HighResData | undefined)[];
    getHighresReflectivity(scan: number): HighResData;
    getHighresSpectrum(scan?: undefined): (HighResData | undefined)[];
    getHighresSpectrum(scan: number): HighResData;
    getHighresVelocity(
      scan?: undefined,
    ): (HighResData | LegacyMomentData | undefined)[];
    getHighresVelocity(
      scan: number,
    ): HighResData | LegacyMomentData | undefined;
    getScans(): number;
    listElevations(): number[];
    setElevation(elevation: number): void;
  }
}
