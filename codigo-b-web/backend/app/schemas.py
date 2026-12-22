from typing import Literal

from pydantic import BaseModel, Field

from .services.els import DEFAULT_MAX_RESULTS, MAX_RESULTS

Language = Literal["latin", "hebrew"]
Direction = Literal["forward", "backward", "both"]
SearchIn = Literal["pentateuch", "genesis", "exodus", "leviticus", "numbers", "deuteronomy"]
PatternMode = Literal["standard", "atbash", "next", "previous"]


class SearchRequest(BaseModel):
    pattern: str = Field(min_length=1, max_length=100)
    secondaryPattern: str | None = Field(default=None, max_length=100)
    language: Language = "hebrew"
    patternMode: PatternMode = "standard"
    minSkip: int = Field(default=1, ge=1, le=10000)
    maxSkip: int = Field(default=10000, ge=1, le=10000)
    maxResults: int = Field(default=DEFAULT_MAX_RESULTS, ge=1, le=MAX_RESULTS)
    direction: Direction = "both"
    searchIn: SearchIn = "pentateuch"


class MatrixView(BaseModel):
    rows: list[str]
    highlightPrimaryCells: list[str]
    highlightSecondaryCells: list[str]
    skip: int
    origin: int
    anchor: int
    cellStep: int
    rowStarts: list[int]


class MatrixRequest(BaseModel):
    position: int = Field(ge=1, le=304858)
    distance: int = Field(ge=1, le=10000)
    length: int = Field(ge=3, le=25)


class DiscoveryRequest(BaseModel):
    window: MatrixRequest
    mode: Literal["adjacent", "stride"] = "adjacent"
    minimum: Literal[3, 4] = 4


class MatrixResponse(BaseModel):
    status: Literal["available", "unavailable"]
    matrix: MatrixView | None = None
    reason: str | None = None


class StudyTerm(BaseModel):
    pattern: str = Field(min_length=1, max_length=100)
    language: Language = "hebrew"
    patternMode: PatternMode = "standard"


class SecondaryRequest(StudyTerm):
    window: MatrixRequest


class AssociationRequest(StudyTerm):
    windows: list[MatrixRequest] = Field(min_length=1, max_length=32)
    includeAdjacent: bool = False


class SheetReferences(BaseModel):
    window: MatrixRequest
    terms: list[StudyTerm] = Field(min_length=1, max_length=25)


class VerseRequest(BaseModel):
    positions: list[int] = Field(min_length=1, max_length=25)


class SearchWitness(BaseModel):
    p: int
    q: int
    signedStep: int


class SearchResult(BaseModel):
    id: str
    pattern: str
    transformedPattern: str
    matchedSequence: str
    letterPositions: list[int]
    startPosition: int
    skip: int
    direction: Direction
    witness: SearchWitness
    matrix: MatrixView | None = None


class CorpusMeta(BaseModel):
    sourceFile: str
    sha256: str
    length: int
    encoding: str
    normalization: str
    positionBase: Literal[1] = 1
    verseMappingVerified: Literal[False] = False


class SearchMeta(BaseModel):
    durationMs: float
    returnedMatches: int
    source: str
    partial: bool
    truncated: bool
    reason: Literal["work_limit", "time_limit", "result_limit", "native_cap"] | None
    workUnits: int
    workLimit: int
    maxResults: int
    timeLimitSeconds: float
    orientationReversed: bool
    input: dict
    corpus: CorpusMeta
    notices: list[str]


class SearchResponse(BaseModel):
    results: list[SearchResult]
    meta: SearchMeta
