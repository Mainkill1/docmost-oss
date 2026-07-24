/**
 * `formula` field descriptor (Unit F2). SYSTEM / read-only: cell values are
 * precomputed server-side and shipped in `cells` (an in-band ErrorCell object
 * for errors). The ConfigUI is a formula editor that parses/resolves/typechecks
 * a source string against the sibling properties using `@docmost/base-formula/
 * client`, offers a function picker from the registry, and stores the compiled
 * `FormulaTypeOptions`. The server evaluator is NEVER imported here.
 */

import React, { useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Menu,
  Stack,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconMathFunction,
  IconPlus,
} from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  allFunctions,
  BaseFormulaGraph,
  compile,
  CycleError,
  isError,
  ParseError,
  ResolveError,
  TypecheckError,
  type FnDescriptor,
  type FormulaTypeOptions as PkgFormulaTypeOptions,
  type NameToId,
} from "@docmost/base-formula/client";
import {
  activeBaseAtom,
  formulaRecomputeAtomFamily,
} from "@/features/base/atoms/base-atoms";
import type {
  BasePropertyType,
  FormulaTypeOptions,
  IBaseProperty,
} from "@/features/base/types/base.types";
import type {
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { propertyTypeToResultType } from "./shared/util";

// ---------------------------------------------------------------------------
// Cell renderer (precomputed value / error cell)
// ---------------------------------------------------------------------------

function formatFormulaValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

function FormulaCellRenderer({ value, property }: CellRendererProps) {
  const recompute = useAtomValue(formulaRecomputeAtomFamily(property.pageId));
  const running =
    recompute.state === "running" &&
    (!recompute.propertyIds || recompute.propertyIds.includes(property.id));

  if (isError(value)) {
    return (
      <Tooltip label={(value as any).msg ?? "Error"} withArrow>
        <Badge color="red" variant="light" size="sm" leftSection={<IconAlertTriangle size={12} />}>
          {(value as any).__err ?? "ERROR"}
        </Badge>
      </Tooltip>
    );
  }

  const text = formatFormulaValue(value);
  return (
    <Group gap={4} wrap="nowrap">
      <Text size="sm" c={running ? "dimmed" : undefined} lineClamp={1}>
        {text}
      </Text>
      {running && (
        <Text size="xs" c="dimmed">
          …
        </Text>
      )}
    </Group>
  );
}

function FormulaRowDetailField(props: RowDetailFieldProps) {
  // Always read-only (precomputed).
  return (
    <FormulaCellRenderer value={props.value} property={props.property} row={props.row} />
  );
}

// ---------------------------------------------------------------------------
// Config UI — formula editor
// ---------------------------------------------------------------------------

interface CompileState {
  ok: boolean;
  message?: string;
  resultType?: string;
  compiled?: PkgFormulaTypeOptions;
}

/** Build name->id + id->resultType maps from the sibling properties. */
function buildMaps(
  properties: IBaseProperty[],
  selfId: string | undefined,
): { nameToId: NameToId; propTypes: Record<string, ReturnType<typeof propertyTypeToResultType>>; otherFormulas: IBaseProperty[] } {
  const nameToId: NameToId = {};
  const propTypes: Record<string, ReturnType<typeof propertyTypeToResultType>> = {};
  const otherFormulas: IBaseProperty[] = [];
  for (const p of properties) {
    if (p.id === selfId) continue;
    nameToId[p.name] = p.id;
    propTypes[p.id] = formulaResultTypeOf(p);
    if (p.type === "formula") otherFormulas.push(p);
  }
  return { nameToId, propTypes, otherFormulas };
}

/** A formula property's static result type is its own declared resultType. */
function formulaResultTypeOf(p: IBaseProperty) {
  if (p.type === "formula" && p.typeOptions?.formula?.resultType) {
    return p.typeOptions.formula.resultType;
  }
  return propertyTypeToResultType(p.type as BasePropertyType);
}

function FormulaConfigUI({ property, typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  const base = useAtomValue(activeBaseAtom);
  const properties = base?.properties ?? [];

  const [source, setSource] = useState<string>(
    typeOptions.formula?.source ?? "",
  );

  const { nameToId, propTypes, otherFormulas } = useMemo(
    () => buildMaps(properties, property?.id),
    [properties, property?.id],
  );

  const functions = useMemo(() => groupFunctions(allFunctions()), []);

  const state: CompileState = useMemo(() => {
    const src = source.trim();
    if (!src) return { ok: false };
    try {
      const compiled = compile(src, nameToId, propTypes);
      // Cycle detection: fold in the other formula props + this candidate.
      if (property?.id) {
        const graph = BaseFormulaGraph.from(
          otherFormulas.map((f) => ({
            id: f.id,
            dependencies: f.typeOptions?.formula?.dependencies ?? [],
          })),
        );
        graph.addFormula(property.id, compiled.dependencies); // throws on cycle
      }
      return {
        ok: true,
        resultType: compiled.resultType,
        compiled,
      };
    } catch (err) {
      return { ok: false, message: describeError(err, t) };
    }
  }, [source, nameToId, propTypes, otherFormulas, property?.id, t]);

  const apply = () => {
    if (!state.ok || !state.compiled) return;
    onChange({
      ...typeOptions,
      // package + wire FormulaTypeOptions are structurally compatible.
      formula: state.compiled as unknown as FormulaTypeOptions,
    });
  };

  const insert = (fn: FnDescriptor) => {
    setSource((s) => `${s}${fn.name}()`);
  };

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center">
        <Text size="sm" fw={500}>
          {t("Formula")}
        </Text>
        <Menu withinPortal position="bottom-end" shadow="md" width={280}>
          <Menu.Target>
            <Button size="xs" variant="light" leftSection={<IconPlus size={14} />}>
              {t("Function")}
            </Button>
          </Menu.Target>
          <Menu.Dropdown mah={360} style={{ overflowY: "auto" }}>
            {functions.map(([category, fns]) => (
              <React.Fragment key={category}>
                <Menu.Label>{category}</Menu.Label>
                {fns.map((fn) => (
                  <Menu.Item key={fn.name} onClick={() => insert(fn)}>
                    <Tooltip label={fn.doc} withArrow position="left" multiline w={240}>
                      <Text size="sm">{fn.name}</Text>
                    </Tooltip>
                  </Menu.Item>
                ))}
              </React.Fragment>
            ))}
          </Menu.Dropdown>
        </Menu>
      </Group>

      <Textarea
        autosize
        minRows={2}
        maxRows={8}
        placeholder={t("e.g. round(Price * Quantity, 2)")}
        value={source}
        onChange={(e) => setSource(e.currentTarget.value)}
        styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)" } }}
      />

      {state.message && (
        <Alert color="red" variant="light" p="xs" icon={<IconAlertTriangle size={16} />}>
          {state.message}
        </Alert>
      )}

      {state.ok && (
        <Group gap="xs">
          <Text size="xs" c="dimmed">
            {t("Returns")}
          </Text>
          <Badge size="sm" variant="light">
            {state.resultType}
          </Badge>
        </Group>
      )}

      <Box>
        <Button
          size="xs"
          onClick={apply}
          disabled={!state.ok}
        >
          {t("Save formula")}
        </Button>
      </Box>
    </Stack>
  );
}

function groupFunctions(fns: FnDescriptor[]): [string, FnDescriptor[]][] {
  const map = new Map<string, FnDescriptor[]>();
  for (const fn of fns) {
    const list = map.get(fn.category) ?? [];
    list.push(fn);
    map.set(fn.category, list);
  }
  return [...map.entries()];
}

function describeError(err: unknown, t: (k: string, o?: any) => string): string {
  if (err instanceof ResolveError) {
    return t("Unknown property: {{name}}", { name: err.propName });
  }
  if (err instanceof CycleError) {
    return t("This formula creates a circular reference");
  }
  if (
    err instanceof ParseError ||
    err instanceof TypecheckError ||
    err instanceof Error
  ) {
    return err.message;
  }
  return t("Invalid formula");
}

// ---------------------------------------------------------------------------
// Descriptor
// ---------------------------------------------------------------------------

export const formulaField: FieldDescriptor = {
  type: "formula",
  icon: IconMathFunction,
  label: "Formula",
  CellRenderer: FormulaCellRenderer,
  CellEditor: FormulaCellRenderer as unknown as FieldDescriptor["CellEditor"],
  RowDetailField: FormulaRowDetailField,
  ConfigUI: FormulaConfigUI,
  defaultTypeOptions: () => ({}),
  filterInputKind: "text",
  isSystem: true,
  supportedOperators: ["isEmpty", "isNotEmpty"],
};
