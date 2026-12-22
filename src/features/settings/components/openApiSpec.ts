export const OPENAPI_YAML_SPEC = `openapi: 3.1.0
info:
  title: Anlyzr Business Validation API
  description: API for managing hypothesis-driven business validation, tracking experiment evidence, and retrieving project verdicts in Anlyzr.
  version: 1.0.0
servers:
  - url: https://api.anlyzr.dev
    description: Production Cloud Server
  - url: http://localhost:8080
    description: Local Development Server

paths:
  /api/projects:
    get:
      operationId: listProjects
      summary: List accessible business validation projects
      parameters:
        - name: includeArchived
          in: query
          required: false
          schema:
            type: boolean
            default: false
      responses:
        '200':
          description: A list of business projects
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/BusinessProjectDto'
    post:
      operationId: createProject
      summary: Create a new project and initialize hypotheses
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ProjectDraftReq'
      responses:
        '201':
          description: The created business project
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/BusinessProjectDto'

  /api/projects/{id}:
    get:
      operationId: getProject
      summary: Get detailed project metrics, hypotheses, and verdict
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Project details
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/BusinessProjectDto'
        '404':
          description: Project not found

  /api/projects/{id}/autonomous/start:
    post:
      operationId: startAutonomousValidation
      summary: Start an autonomous validation run for a project
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/StartAutonomousReq'
      responses:
        '202':
          description: Validation run started
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/BusinessProjectDto'

  /api/projects/{id}/branches:
    post:
      operationId: createBranchPivot
      summary: Create a pivot branch with refined ICP or value proposition
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateBranchReq'
      responses:
        '201':
          description: Created branch details
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/BusinessProjectDto'

  /api/projects/{projectId}/swot:
    parameters:
      - name: projectId
        in: path
        required: true
        schema: { type: string }
    get:
      operationId: listSwot
      summary: Read saved user-authored SWOT with original evidence statuses
      responses:
        '200':
          description: Saved entries; links do not verify assessments
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/SwotEntry' }
    post:
      operationId: createSwotEntry
      summary: Create a SWOT assessment using evidence from this project
      x-openai-isConsequential: true
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/SwotDraft' }
      responses:
        '201':
          description: All saved SWOT entries
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/SwotEntry' }
  /api/projects/{projectId}/swot/{entryId}:
    parameters:
      - name: projectId
        in: path
        required: true
        schema: { type: string }
      - name: entryId
        in: path
        required: true
        schema: { type: string }
      - name: version
        in: query
        required: true
        description: Current saved version; stale writes return 409
        schema: { type: integer, minimum: 0 }
    put:
      operationId: updateSwotEntry
      summary: Update a saved SWOT assessment without overwriting a concurrent edit
      x-openai-isConsequential: true
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/SwotDraft' }
      responses:
        '200':
          description: All saved SWOT entries
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/SwotEntry' }
        '409': { description: Saved version changed; reload before editing }
    delete:
      operationId: deleteSwotEntry
      summary: Delete the assessment while preserving linked evidence
      x-openai-isConsequential: true
      responses:
        '200':
          description: Remaining saved SWOT entries
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/SwotEntry' }
        '409': { description: Saved version changed; reload before deleting }

  /api/auth/mcp-device/start:
    post:
      operationId: startMcpDeviceAuth
      summary: Start an OAuth 2.0 style MCP device authorization challenge
      security: []
      requestBody:
        required: false
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/McpDeviceStartReq'
      responses:
        '200':
          description: Device authorization challenge issued
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/McpDeviceStartRes'

  /api/auth/mcp-device/approve:
    post:
      operationId: approveMcpDeviceAuth
      summary: Approve or deny a pending MCP device authorization challenge
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/McpDeviceApproveReq'
      responses:
        '200':
          description: Device authorization decision recorded
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/McpDeviceApproveRes'

  /api/auth/mcp-device/token:
    post:
      operationId: pollMcpDeviceToken
      summary: Poll and redeem an approved MCP device authorization challenge for a scoped API token
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/McpDeviceTokenReq'
      responses:
        '200':
          description: Scoped MCP token redeemed
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/McpDeviceTokenRes'
        '202':
          description: Authorization still pending user approval in browser

components:
  securitySchemes:
    apiKeyAuth:
      type: apiKey
      in: header
      name: X-API-Key
      description: Scoped Anlyzr MCP or User API Key

  schemas:
    McpDeviceStartReq:
      type: object
      properties:
        clientName:
          type: string
          example: Anlyzr MCP Bridge
        scopes:
          type: array
          items:
            type: string
          example: [mcp:read, mcp:write]
    McpDeviceStartRes:
      type: object
      required: [deviceCode, userCode, verificationUri, verificationUriComplete, expiresIn, intervalSeconds]
      properties:
        deviceCode: { type: string }
        userCode: { type: string }
        verificationUri: { type: string }
        verificationUriComplete: { type: string }
        expiresIn: { type: integer }
        intervalSeconds: { type: integer }
    McpDeviceApproveReq:
      type: object
      required: [userCode]
      properties:
        userCode: { type: string }
        approved: { type: boolean }
        decision:
          type: string
          enum: [approve, deny]
    McpDeviceApproveRes:
      type: object
      required: [status, userCode]
      properties:
        status:
          type: string
          enum: [approved, denied]
        userCode: { type: string }
        message: { type: string }
    McpDeviceTokenReq:
      type: object
      required: [deviceCode]
      properties:
        deviceCode: { type: string }
    McpDeviceTokenRes:
      type: object
      required: [status, apiKey]
      properties:
        status: { type: string }
        apiKey: { type: string }
        token: { type: string }
        scopes:
          type: array
          items: { type: string }
        expiresAt: { type: string }
    SwotDraft:
      type: object
      required: [category, statement]
      properties:
        category:
          type: string
          enum: [strength, weakness, opportunity, threat]
        statement: { type: string, minLength: 1, maxLength: 2000 }
        evidenceId:
          type: [string, 'null']
          maxLength: 36
          description: Optional evidence ID belonging to this project
    SwotEntry:
      allOf:
        - $ref: '#/components/schemas/SwotDraft'
        - type: object
          required: [id, version]
          properties:
            id: { type: string }
            version: { type: integer, minimum: 0 }
            evidenceStatus:
              type: [string, 'null']
              description: Original evidence status; SWOT does not upgrade verification
    ProjectDraftReq:
      type: object
      required:
        - idea
      properties:
        idea:
          type: string
          description: Core business concept, value proposition, or idea description
          example: AI assistant that drafts personalized appointment re-engagement emails for dental clinics
        targetCustomer:
          type: string
          description: Target customer segment or ideal customer profile
          example: Independent dental practice owners
        categoryHint:
          type: string
          description: Optional industry or business model hint
          example: b2b_saas
        primaryGoal:
          type: string
          description: Primary validation objective
          example: Validate willingness to pay $199/month
        businessName:
          type: string
          description: Optional business or project name
          example: Dentist outreach autopilot
        website:
          type: string
          description: Optional website URL for existing business analysis
          example: https://example.com
        subjectType:
          type: string
          enum: [IDEA, EXISTING_BUSINESS]
          default: IDEA
          description: Validation subject type

    StartAutonomousReq:
      type: object
      properties:
        goal:
          type: string
          description: Autonomous validation objective
          example: Validate problem acuteness and differentiation against generic CRM plugins
        maxIterations:
          type: integer
          default: 3
          description: Maximum validation loop iterations
        constraints:
          type: string
          description: Operational or resource constraints
          example: Budget capped at $500; no cold phone calling

    CreateBranchReq:
      type: object
      required:
        - name
        - reason
      properties:
        name:
          type: string
          description: Name of the strategic pivot branch
          example: Veterinary Clinics Pivot
        reason:
          type: string
          description: Reasoning and evidence triggering the pivot
          example: Dental clinics reported high regulatory friction; veterinary clinics showed faster adoption
        parentBranchId:
          type: string
          description: Optional parent branch ID
        changedTargetCustomer:
          type: string
          description: Updated target customer segment
          example: Small private animal hospitals
        changedValueProposition:
          type: string
          description: Updated value proposition
          example: Automatic patient follow-up and vaccination reminder workflow
        assumptionsChanged:
          type: array
          items:
            type: string
          description: List of invalidated assumptions triggering pivot
        unresolvedQuestion:
          type: string
          description: Primary riskiest question for the new branch
        intendedExperiment:
          type: string
          description: Next validation experiment planned

    BranchDto:
      type: object
      properties:
        id:
          type: string
        name:
          type: string
        status:
          type: string
        reason:
          type: string
        confidence:
          type: integer
        changedTargetCustomer:
          type: string
        changedValueProp:
          type: string

    BusinessProjectDto:
      type: object
      properties:
        id:
          type: string
        name:
          type: string
        originalIdea:
          type: string
        targetCustomer:
          type: string
        stage:
          type: string
        confidence:
          type: integer
        decision:
          type: string
        recommendedDecision:
          type: string
        health:
          type: string
        hypotheses:
          type: array
          items:
            type: object
            properties:
              id:
                type: string
              statement:
                type: string
              category:
                type: string
              status:
                type: string
        branches:
          type: array
          items:
            $ref: '#/components/schemas/BranchDto'
        decisionProvenance:
          type: object
          properties:
            strongestSupport:
              type: string
            strongestContradiction:
              type: string
            biggestUnknown:
              type: string
            verdictReason:
              type: string

security:
  - apiKeyAuth: []`;
