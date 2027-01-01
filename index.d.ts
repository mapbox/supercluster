// Public types for supercluster

import type {BBox, Feature, GeoJsonProperties, MultiPoint, Point} from 'geojson';

/** Default properties type, allowing any properties. Prefer concrete types where you can. */
export interface AnyProps { [name: string]: any; }

// Constructor input: every field is optional and falls back to its default. Each is also
// explicitly `| undefined` so that callers with `exactOptionalPropertyTypes` enabled can assign
// `undefined` directly (e.g. from a spread or a conditional), not only omit the field. The
// resolved set of options, with defaults filled in, is what `Supercluster.options` exposes.
export interface Options<P, C> {
    /** Minimum zoom level at which clusters are generated. @default 0 */
    minZoom?: number | undefined;
    /** Maximum zoom level at which clusters are generated; capped at 30. @default 16 */
    maxZoom?: number | undefined;
    /** Minimum number of points to form a cluster. @default 2 */
    minPoints?: number | undefined;
    /** Cluster radius, in pixels. @default 40 */
    radius?: number | undefined;
    /** (Tiles) Tile extent; radius is calculated relative to this value. @default 512 */
    extent?: number | undefined;
    /** Size of the KD-tree leaf node; affects performance. @default 64 */
    nodeSize?: number | undefined;
    /** Whether timing info should be logged. @default false */
    log?: boolean | undefined;
    /** Whether to generate ids for input features in vector tiles. @default false */
    generateId?: boolean | undefined;
    /** Cluster properties for a single point, e.g. `props => ({sum: props.myValue})`. Defaults to identity. */
    map?: ((props: P) => C) | undefined;
    /** Merges two clusters' properties, e.g. `(accumulated, props) => { accumulated.sum += props.sum; }` */
    reduce?: ((accumulated: C, props: Readonly<C>) => void) | null | undefined;
}

// Resolved form of Options: every default has been applied, so `undefined` is dropped from the
// property types (reduce's `null` is kept — that's its default). Keeps `Supercluster.options` as
// strongly typed as before, even now that Options itself admits `| undefined`.
type ResolvedOptions<P, C> = {
    [K in keyof Options<P, C>]-?: Exclude<Options<P, C>[K], undefined>;
};

/** A GeoJSON Feature whose geometry is a Point — what getClusters and getLeaves hand back. */
export type PointFeature<P> = Feature<Point, P>;

/** Input features may also be MultiPoints, clustered as one individual point per coordinate. */
export type InputFeature<P> = Feature<Point | MultiPoint, P>;

export interface ClusterProperties {
    /** Always `true`, marking the feature as a cluster rather than an individual point. */
    cluster: true;
    cluster_id: number;
    point_count: number;
    /** `point_count` abbreviated as a string past 1000 (e.g. `1.3k`), the raw number below it. */
    point_count_abbreviated: string | number;
}

export type ClusterFeature<C> = PointFeature<ClusterProperties & C>;

// An individual point's tags are its input feature's `properties`, passed through verbatim, so they
// carry the spec's `null` as well as the `undefined` of a feature that omitted the member entirely.
// Same passthrough as geojson-vt's `Tags`, and callers writing tags out have to handle both.
export type TileTags<C, P> = (ClusterProperties & C) | P | null | undefined;

/**
 * Nested envelope returned by getTile(). Coords are extent-scaled ints in tile space, and `tags`
 * (not `properties`) matches geojson-vt and gl-js's geojson_rt.ts.
 */
export interface TileFeature<C, P> {
    id?: number | string;
    type: 1;
    geometry: [number, number][];
    tags: TileTags<C, P>;
}

export interface Tile<C, P> {
    features: TileFeature<C, P>[];
}

/**
 * Flat envelope returned by getTileRaw(), structurally a subset of geojson-vt's `RawFeature`: every
 * clustered feature is a lone point, so only the `type: 4` variant with inline `x`/`y` appears.
 */
export interface RawFeature<C, P> {
    id?: number | string;
    type: 4;
    x: number;
    y: number;
    tags: TileTags<C, P>;
}

export interface RawTile<C, P> {
    readonly features: readonly RawFeature<C, P>[];
}

/** A very fast geospatial point clustering library. */
export default class Supercluster<
    P extends GeoJsonProperties = AnyProps,
    C extends GeoJsonProperties = AnyProps,
> {
    constructor(options?: Options<P, C>);

    options: Readonly<ResolvedOptions<P, C>>;

    /** Loads an array of point (or multi-point) features. Once loaded, the index is immutable. */
    load(points: InputFeature<P>[]): this;

    /** Clusters and points for the given bbox (`[westLng, southLat, eastLng, northLat]`) and zoom. */
    getClusters(bbox: BBox, zoom: number): (ClusterFeature<C> | PointFeature<P>)[];

    /** A geojson-vt-compatible tile of cluster/point features, or `null` where there's no data. */
    getTile(zoom: number, x: number, y: number): Tile<C, P> | null;

    /** The same tile with coords inline (`type: 4`, `x`/`y`), matching geojson-vt's getTileRaw. */
    getTileRaw(zoom: number, x: number, y: number): RawTile<C, P> | null;

    /** The children of a cluster on the next zoom level. Throws if `clusterId` doesn't exist. */
    getChildren(clusterId: number): (ClusterFeature<C> | PointFeature<P>)[];

    /** All points of a cluster, with pagination support. */
    getLeaves(clusterId: number, limit?: number, offset?: number): PointFeature<P>[];

    /** The zoom on which a cluster expands into several children (useful for "click to zoom"). */
    getClusterExpansionZoom(clusterId: number): number;
}

