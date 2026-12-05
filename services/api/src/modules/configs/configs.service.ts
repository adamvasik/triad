import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigStatus, Prisma } from '@prisma/client';
import { ConfigSchema, Config } from '@triad/config';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateConfigDto, UpdateConfigDto } from './dto/config.dto';
import { getPlanLimits } from '../billing/plan-limits.util';
import { PaginationQueryDto, normalizePagination } from '../../common/dto/pagination.dto';
import { AuditService } from '../audit/audit.service';

export function buildPergolaTemplateConfig(name = 'Bioclimatic Pergola'): Config {
  return {
    meta: {
      id: `pergola_${Date.now()}`,
      name,
      version: '1.0',
    },
    style: {
      primaryColor: '#0f172a',
      accentColor: '#2563eb',
      backgroundColor: '#f8fafc',
      layoutMode: 'sidebar',
      showPrice: true,
      allowQuote: true,
      enableAR: true,
    },
    assets: [
      {
        id: 'pergola_base',
        type: 'glb',
        url: '/pergola.glb',
        unit: 'm',
        scaleReference: { width: 2, height: 3, depth: 2 },
        namedNodes: {
          pergola: 'pergola',
          beamX1: 'beamX1',
          beamX2: 'beamX2',
          beamY1: 'beamY1',
          beamY2: 'beamY2',
          pillar1: 'pillar1',
          pillar2: 'pillar2',
          pillar3: 'pillar3',
          pillar4: 'pillar4',
          roofScale: 'roofScale',
          sideGlass: 'sideGlass',
        },
      },
    ],
    fields: [
      {
        id: 'width',
        type: 'dimension',
        label: 'Width (m)',
        default: 4,
        min: 2,
        max: 8,
        step: 0.25,
        unit: 'm',
        axes: ['x'],
        stepGroup: 'Dimensions',
        description: 'Total width span of the pergola structure.',
      },
      {
        id: 'depth',
        type: 'dimension',
        label: 'Depth (m)',
        default: 3,
        min: 2,
        max: 6,
        step: 0.25,
        unit: 'm',
        axes: ['z'],
        stepGroup: 'Dimensions',
        description: 'Total projection depth from front to back.',
      },
      {
        id: 'height',
        type: 'dimension',
        label: 'Height (m)',
        default: 2.8,
        min: 2.2,
        max: 3.5,
        step: 0.1,
        unit: 'm',
        axes: ['y'],
        stepGroup: 'Dimensions',
        description: 'Clearance height under the beams.',
      },
      {
        id: 'roofType',
        type: 'enum',
        label: 'Roof System',
        options: ['bioclimatic_louvers', 'insulated_glass', 'retractable_textile'],
        default: 'bioclimatic_louvers',
        stepGroup: 'Roof & Finish',
        description: 'Select roof cover style.',
        visibilityRule: { '==': [{ var: 'fields.showRoof' }, true] },
      },
      {
        id: 'showRoof',
        type: 'boolean',
        label: 'Include Roof Canopy',
        default: true,
        stepGroup: 'Roof & Finish',
      },
      {
        id: 'showSideGlass',
        type: 'boolean',
        label: 'Sliding Glass Wall',
        default: false,
        stepGroup: 'Roof & Finish',
        description: 'Add a full-width tempered glass side enclosure.',
      },
      {
        id: 'frameColor',
        type: 'color',
        label: 'Frame Finish Color',
        default: '#334155',
        control: 'picker',
        stepGroup: 'Roof & Finish',
      },
    ],
    bindings: [
      {
        fieldId: 'width',
        stages: [
          {
            name: 'scale',
            actions: [
              {
                type: 'stretchGeometry',
                target: ['beamX1', 'beamX2'],
                axis: 'x',
                scaleExpr: { '/': [{ '+': [{ var: 'fields.width' }, 0.1] }, 2.1] },
              },
            ],
          },
          {
            name: 'layout',
            actions: [
              {
                type: 'transform',
                target: ['pillar1', 'pillar2', 'beamY1'],
                translate: [{ '/': [{ '-': [{ var: 'fields.width' }, 2] }, 2] }, 0, 0],
              },
              {
                type: 'transform',
                target: ['pillar3', 'pillar4', 'beamY2'],
                translate: [{ '/': [{ '-': [2, { var: 'fields.width' }] }, 2] }, 0, 0],
              },
            ],
          },
        ],
      },
      {
        fieldId: 'depth',
        stages: [
          {
            name: 'scale',
            actions: [
              {
                type: 'stretchGeometry',
                target: ['beamY1', 'beamY2'],
                axis: 'z',
                scaleExpr: { '/': [{ '+': [{ var: 'fields.depth' }, 0.1] }, 2.1] },
              },
              {
                type: 'stretchGeometry',
                target: ['roofScale'],
                axis: 'z',
                scaleExpr: { '/': [{ var: 'fields.depth' }, 2] },
              },
            ],
          },
          {
            name: 'layout',
            actions: [
              {
                type: 'transform',
                target: ['pillar2', 'pillar4', 'beamX2'],
                translate: [0, 0, { '/': [{ '-': [{ var: 'fields.depth' }, 2] }, 2] }],
              },
              {
                type: 'transform',
                target: ['pillar1', 'pillar3', 'beamX1'],
                translate: [0, 0, { '/': [{ '-': [2, { var: 'fields.depth' }] }, 2] }],
              },
            ],
          },
        ],
      },
      {
        fieldId: 'height',
        stages: [
          {
            name: 'scale',
            actions: [
              {
                type: 'stretchGeometry',
                target: ['pillar1', 'pillar2', 'pillar3', 'pillar4'],
                axis: 'y',
                scaleExpr: { '/': [{ var: 'fields.height' }, 3] },
              },
              {
                type: 'transform',
                target: ['roofScale'],
                translate: [0, { var: 'fields.height' }, 0],
              },
            ],
          },
          {
            name: 'layout',
            actions: [
              {
                type: 'transform',
                target: ['beamX1', 'beamX2', 'beamY1', 'beamY2'],
                translate: [0, { '-': [{ var: 'fields.height' }, 3] }, 0],
              },
            ],
          },
        ],
      },
      {
        fieldId: 'roofType',
        when: {
          and: [
            { '==': [{ var: 'fields.showRoof' }, true] },
            { '==': [{ var: 'fields.roofType' }, 'bioclimatic_louvers'] },
          ],
        },
        stages: [
          {
            name: 'pre',
            actions: [
              {
                type: 'setColor',
                target: ['roofScale'],
                color: { var: 'fields.frameColor' },
              },
            ],
          },
          {
            name: 'layout',
            actions: [
              {
                type: 'repeatModule',
                prefabId: 'roofScale',
                targetContainer: 'pergola',
                axis: 'x',
                mode: 'fit',
                moduleLength: 0.22,
                availableSpanExpr: { '-': [{ var: 'fields.width' }, 0.2] },
                resultKey: 'derived.louverCount',
              },
            ],
          },
          {
            name: 'finalize',
            actions: [
              {
                type: 'setVisibility',
                target: ['roofScale'],
                value: false,
              },
            ],
          },
        ],
      },
      {
        fieldId: 'roofType',
        when: {
          and: [
            { '==': [{ var: 'fields.showRoof' }, true] },
            { '!=': [{ var: 'fields.roofType' }, 'bioclimatic_louvers'] },
          ],
        },
        stages: [
          {
            name: 'scale',
            actions: [
              {
                type: 'stretchGeometry',
                target: ['roofScale'],
                axis: 'x',
                scaleExpr: { '/': [{ var: 'fields.width' }, 0.02] },
              },
              {
                type: 'stretchGeometry',
                target: ['roofScale'],
                axis: 'y',
                scaleExpr: 0.25,
              },
            ],
          },
          {
            name: 'finalize',
            actions: [
              {
                type: 'setVisibility',
                target: ['roofScale'],
                value: true,
              },
              {
                type: 'setColor',
                target: ['roofScale'],
                color: {
                  if: [
                    { '==': [{ var: 'fields.roofType' }, 'insulated_glass'] },
                    '#93c5fd',
                    '#f5f5dc',
                  ],
                },
              },
            ],
          },
        ],
      },
      {
        fieldId: 'showRoof',
        when: { '==': [{ var: 'fields.showRoof' }, false] },
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setVisibility',
                target: ['roofScale'],
                value: false,
              },
            ],
          },
        ],
      },
      {
        fieldId: 'showSideGlass',
        stages: [
          {
            name: 'pre',
            actions: [
              {
                type: 'setVisibility',
                target: ['sideGlass'],
                value: { var: 'fields.showSideGlass' },
              },
            ],
          },
          {
            name: 'scale',
            actions: [
              {
                type: 'transform',
                target: ['sideGlass'],
                scale: [{ var: 'fields.width' }, { var: 'fields.height' }, 1],
                translate: [
                  0,
                  { '/': [{ var: 'fields.height' }, 2] },
                  { '/': [{ var: 'fields.depth' }, 2] },
                ],
              },
            ],
          },
        ],
      },
      {
        fieldId: 'frameColor',
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setColor',
                target: [
                  'beamX1',
                  'beamX2',
                  'beamY1',
                  'beamY2',
                  'pillar1',
                  'pillar2',
                  'pillar3',
                  'pillar4',
                ],
                color: { var: 'fields.frameColor' },
              },
            ],
          },
        ],
      },
    ],
    pricing: {
      base_price_cents: 450000,
      currency: 'EUR',
      rules: [
        { type: 'per_meter', field_id: 'width', rate_cents: 45000 },
        { type: 'per_meter', field_id: 'depth', rate_cents: 35000 },
        {
          type: 'option_fixed',
          field_id: 'roofType',
          opt_value: 'insulated_glass',
          amount_cents: 180000,
        },
        {
          type: 'option_fixed',
          field_id: 'roofType',
          opt_value: 'bioclimatic_louvers',
          amount_cents: 120000,
        },
        {
          type: 'option_fixed',
          field_id: 'showRoof',
          opt_value: false,
          amount_cents: -80000,
        },
        {
          type: 'option_fixed',
          field_id: 'showSideGlass',
          opt_value: true,
          amount_cents: 95000,
        },
      ],
    },
  };
}

@Injectable()
export class ConfigsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private slugify(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
  }

  private async validateConfigPayload(orgId: string, rawConfig: Record<string, any>) {
    const parsed = ConfigSchema.safeParse(rawConfig);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ');
      throw new BadRequestException(`Invalid config JSON schema: ${issues}`);
    }

    // Verify any referenced internal asset belongs to this org (multi-tenant isolation)
    const assets = parsed.data.assets || [];
    for (const assetRef of assets) {
      const candidateIds = new Set<string>();
      if (assetRef.id) {
        candidateIds.add(assetRef.id);
      }
      const urlMatch = assetRef.url?.match(/\/assets\/([^/]+)\/file/);
      if (urlMatch?.[1]) {
        candidateIds.add(urlMatch[1]);
      }

      for (const candidateId of candidateIds) {
        const dbAsset = await this.prisma.asset.findUnique({
          where: { id: candidateId },
        });
        if (dbAsset && dbAsset.organizationId !== orgId) {
          throw new ForbiddenException(
            `Asset "${candidateId}" does not belong to this organization.`,
          );
        }
      }
    }

    return parsed.data;
  }

  private async runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (typeof (this.prisma as any).$transaction === 'function') {
      return this.prisma.$transaction(fn);
    }
    return fn(this.prisma as unknown as Prisma.TransactionClient);
  }

  private async assertConfigQuota(orgId: string): Promise<void> {
    if (
      typeof this.prisma.organization?.findUnique !== 'function' ||
      typeof this.prisma.config?.count !== 'function'
    ) {
      return;
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true },
    });
    if (!org) return;

    const limits = getPlanLimits(org.plan);
    const currentCount = await this.prisma.config.count({
      where: { organizationId: orgId },
    });
    if (currentCount >= limits.configs) {
      throw new ForbiddenException(
        `Your ${org.plan} plan allows up to ${limits.configs} configurator(s). Upgrade your plan to create more.`,
      );
    }
  }

  private async createVersionedConfig(data: {
    orgId: string;
    name: string;
    slug?: string | null;
    jsonConfig: any;
  }) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.runInTransaction(async (tx) => {
          const latest = await tx.config.findFirst({
            where: { organizationId: data.orgId, name: data.name },
            orderBy: { version: 'desc' },
          });
          const nextVersion = (latest?.version || 0) + 1;

          return tx.config.create({
            data: {
              name: data.name,
              slug: data.slug ?? this.slugify(data.name),
              version: nextVersion,
              status: ConfigStatus.DRAFT,
              jsonConfig: data.jsonConfig,
              organizationId: data.orgId,
            },
          });
        });
      } catch (err: any) {
        if (err?.code === 'P2002' && attempt < 2) {
          continue;
        }
        throw err;
      }
    }
    throw new BadRequestException('Failed to allocate unique configurator version.');
  }

  async create(orgId: string, dto: CreateConfigDto) {
    const validatedConfig = await this.validateConfigPayload(orgId, dto.jsonConfig);
    await this.assertConfigQuota(orgId);

    return this.createVersionedConfig({
      orgId,
      name: dto.name,
      slug: dto.slug || this.slugify(dto.name),
      jsonConfig: validatedConfig as any,
    });
  }

  async createPergolaTemplate(orgId: string, customName?: string) {
    const name = customName?.trim() || 'Bioclimatic Pergola';
    const template = buildPergolaTemplateConfig(name);
    return this.create(orgId, {
      name,
      jsonConfig: template as any,
    });
  }

  async findAll(orgId: string, query?: PaginationQueryDto) {
    const { take, skip } = normalizePagination(query);
    return this.prisma.config.findMany({
      where: { organizationId: orgId },
      orderBy: [{ updatedAt: 'desc' }],
      take,
      skip,
    });
  }

  async count(orgId: string): Promise<number> {
    return typeof this.prisma.config?.count === 'function'
      ? this.prisma.config.count({ where: { organizationId: orgId } })
      : 0;
  }

  async findOne(orgId: string, configId: string) {
    const config = await this.prisma.config.findFirst({
      where: { id: configId, organizationId: orgId },
    });
    if (!config) {
      throw new NotFoundException('Configurator not found.');
    }
    return config;
  }

  async update(orgId: string, configId: string, dto: UpdateConfigDto) {
    const existing = await this.findOne(orgId, configId);
    let nextJsonConfig = existing.jsonConfig;
    if (dto.jsonConfig) {
      nextJsonConfig = (await this.validateConfigPayload(orgId, dto.jsonConfig)) as any;
    }

    return this.prisma.config.update({
      where: { id: existing.id },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.jsonConfig ? { jsonConfig: nextJsonConfig as any } : {}),
      },
    });
  }

  async publish(orgId: string, configId: string, actorUserId?: string) {
    const existing = await this.findOne(orgId, configId);
    await this.validateConfigPayload(orgId, existing.jsonConfig as Record<string, any>);

    const updated = await this.runInTransaction(async (tx) => {
      if (
        typeof (tx as any).configVersion?.findFirst === 'function' &&
        typeof (tx as any).configVersion?.create === 'function'
      ) {
        const latest = await (tx as any).configVersion.findFirst({
          where: { configId: existing.id },
          orderBy: { version: 'desc' },
        });
        await (tx as any).configVersion.create({
          data: {
            configId: existing.id,
            version: (latest?.version || 0) + 1,
            jsonConfig: existing.jsonConfig as any,
          },
        });
      }

      return tx.config.update({
        where: { id: existing.id },
        data: {
          status: ConfigStatus.PUBLISHED,
          publishedAt: new Date(),
          publishedJsonConfig: existing.jsonConfig as any,
        } as any,
      });
    });

    await this.auditService?.record({
      organizationId: orgId,
      actorUserId,
      action: 'config.published',
      targetType: 'Config',
      targetId: existing.id,
      metadata: { name: existing.name },
    });

    return updated;
  }

  async listVersions(orgId: string, configId: string) {
    const existing = await this.findOne(orgId, configId);
    if (typeof (this.prisma as any).configVersion?.findMany !== 'function') {
      return [];
    }
    return (this.prisma as any).configVersion.findMany({
      where: { configId: existing.id },
      select: { id: true, version: true, createdAt: true },
      orderBy: { version: 'desc' },
    });
  }

  async rollback(orgId: string, configId: string, version: number, actorUserId?: string) {
    const existing = await this.findOne(orgId, configId);
    if (typeof (this.prisma as any).configVersion?.findUnique !== 'function') {
      throw new NotFoundException('Version history is unavailable.');
    }

    const target = await (this.prisma as any).configVersion.findUnique({
      where: {
        configId_version: {
          configId: existing.id,
          version,
        },
      },
    });
    if (!target) {
      throw new NotFoundException(`Published version v${version} not found.`);
    }

    const updated = await this.runInTransaction(async (tx) => {
      const isPublished = existing.status === ConfigStatus.PUBLISHED;
      if (
        isPublished &&
        typeof (tx as any).configVersion?.findFirst === 'function' &&
        typeof (tx as any).configVersion?.create === 'function'
      ) {
        const latest = await (tx as any).configVersion.findFirst({
          where: { configId: existing.id },
          orderBy: { version: 'desc' },
        });
        await (tx as any).configVersion.create({
          data: {
            configId: existing.id,
            version: (latest?.version || 0) + 1,
            jsonConfig: target.jsonConfig as any,
          },
        });
      }

      return tx.config.update({
        where: { id: existing.id },
        data: {
          jsonConfig: target.jsonConfig as any,
          ...(isPublished
            ? {
                publishedJsonConfig: target.jsonConfig as any,
                publishedAt: new Date(),
              }
            : {}),
        } as any,
      });
    });

    await this.auditService?.record({
      organizationId: orgId,
      actorUserId,
      action: 'config.rolled_back',
      targetType: 'Config',
      targetId: existing.id,
      metadata: { restoredVersion: version },
    });

    return updated;
  }

  async unpublish(orgId: string, configId: string) {
    const existing = await this.findOne(orgId, configId);
    return this.prisma.config.update({
      where: { id: existing.id },
      data: {
        status: ConfigStatus.DRAFT,
      },
    });
  }

  async clone(orgId: string, configId: string) {
    const existing = await this.findOne(orgId, configId);
    await this.assertConfigQuota(orgId);

    return this.createVersionedConfig({
      orgId,
      name: existing.name,
      slug: existing.slug,
      jsonConfig: existing.jsonConfig as any,
    });
  }

  async remove(orgId: string, configId: string, actorUserId?: string) {
    const existing = await this.findOne(orgId, configId);
    if (typeof this.prisma.domain?.count === 'function') {
      const attachedDomains = await this.prisma.domain.count({
        where: { configId: existing.id },
      });
      if (attachedDomains > 0) {
        throw new BadRequestException(
          'Remove or reassign custom domains attached to this configurator before deleting it.',
        );
      }
    }
    await this.prisma.config.delete({ where: { id: existing.id } });
    await this.auditService?.record({
      organizationId: orgId,
      actorUserId,
      action: 'config.deleted',
      targetType: 'Config',
      targetId: existing.id,
      metadata: { name: existing.name },
    });
    return { deleted: true, id: existing.id };
  }
}
