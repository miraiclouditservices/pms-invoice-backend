const mongoose = require('mongoose');
const User = require('../models/User');
const Organisation = require('../models/Organisation');
const Property = require('../models/Property');
const Building = require('../models/Building');
const Floor = require('../models/Floor');
const Unit = require('../models/Unit');
const Occupancy = require('../models/Occupancy');
const TenantCompany = require('../models/TenantCompany');
const Visitor = require('../models/Visitor');
const Complaint = require('../models/Complaint');
const Invoice = require('../models/Invoice');
const CctvDevice = require('../models/CctvDevice');
const CctvChannel = require('../models/CctvChannel');
const Amenity = require('../models/Amenity');
const ParkingSlot = require('../models/ParkingSlot');
const { encryptCredentials } = require('../utils/cctvCrypto');
const logger = require('../config/logger');

const MIRAI_ORG_NAME = 'Mirai Cloud IT Solutions';
const MIRAI_ORG_CODE = 'MIRAI-CLOUD';
const MIRAI_PROP_NAME = 'MiraiCloudItServices';
const MIRAI_PROP_CODE = 'MCIS';
const MIRAI_ADMIN_EMAIL = 'admin@miraiclouditservices.com';
const MIRAI_ADMIN_PASS = 'Password@123';

/**
 * Ensures Mirai Cloud IT Solutions organisation, MiraiCloudItServices property,
 * dedicated user accounts, and speed data across EVERY MODULE.
 */
const ensureMiraiCloudData = async () => {
  try {
    logger.info('[MiraiSeed] Checking and ensuring Mirai Cloud IT Solutions data...');

    // 1. ORGANISATION: Mirai Cloud IT Solutions
    let org = await Organisation.findOne({
      $or: [{ code: MIRAI_ORG_CODE }, { name: MIRAI_ORG_NAME }]
    });

    if (!org) {
      org = await Organisation.create({
        name: MIRAI_ORG_NAME,
        code: MIRAI_ORG_CODE,
        type: 'COMMERCIAL',
        primaryContactName: 'Naveen Tungana',
        contactEmail: MIRAI_ADMIN_EMAIL,
        contactPhone: '+91 9876543210',
        address: 'Plot 18, Cyber Gateway, Hitech City, Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        pincode: '500081',
        website: 'https://miraiclouditservices.com',
        status: 'ACTIVE',
        maxProperties: 20,
        maxUsers: 500
      });
      logger.info(`[MiraiSeed] Created Organisation: ${MIRAI_ORG_NAME} (${MIRAI_ORG_CODE})`);
    } else {
      // Ensure name and active status are up-to-date
      let modified = false;
      if (org.name !== MIRAI_ORG_NAME) {
        org.name = MIRAI_ORG_NAME;
        modified = true;
      }
      if (org.type !== 'COMMERCIAL') {
        org.type = 'COMMERCIAL';
        modified = true;
      }
      if (org.status !== 'ACTIVE') {
        org.status = 'ACTIVE';
        modified = true;
      }
      if (modified) await org.save();
    }

    // 2. PRIMARY USER: admin@miraiclouditservices.com
    let adminUser = await User.findOne({ email: MIRAI_ADMIN_EMAIL });
    if (!adminUser) {
      adminUser = await User.create({
        firstName: 'Mirai Cloud',
        lastName: 'IT Solutions',
        email: MIRAI_ADMIN_EMAIL,
        mobile: '+91 9876543210',
        password: MIRAI_ADMIN_PASS,
        isPlatformAdmin: true,
        organisationId: org._id,
        primaryRole: 'ORGANISATION_OWNER',
        status: 'ACTIVE',
        isEmailVerified: true,
        isMobileVerified: true
      });
      logger.info(`[MiraiSeed] Created Admin User: ${MIRAI_ADMIN_EMAIL}`);
    } else {
      let modified = false;
      if (!adminUser.organisationId || adminUser.organisationId.toString() !== org._id.toString()) {
        adminUser.organisationId = org._id;
        modified = true;
      }
      if (!adminUser.isPlatformAdmin) {
        adminUser.isPlatformAdmin = true;
        modified = true;
      }
      if (adminUser.primaryRole !== 'ORGANISATION_OWNER') {
        adminUser.primaryRole = 'ORGANISATION_OWNER';
        modified = true;
      }
      if (adminUser.status !== 'ACTIVE') {
        adminUser.status = 'ACTIVE';
        modified = true;
      }
      if (modified) await adminUser.save();
    }

    // Also ensure Manager & Security accounts exist for team testing
    const secondaryAccounts = [
      {
        firstName: 'Mirai',
        lastName: 'Manager',
        email: 'manager@miraiclouditservices.com',
        mobile: '+91 9876543211',
        primaryRole: 'PROPERTY_MANAGER'
      },
      {
        firstName: 'Mirai',
        lastName: 'Security Guard',
        email: 'security@miraiclouditservices.com',
        mobile: '+91 9876543212',
        primaryRole: 'SECURITY_GUARD'
      }
    ];

    for (const sec of secondaryAccounts) {
      let u = await User.findOne({ email: sec.email });
      if (!u) {
        await User.create({
          firstName: sec.firstName,
          lastName: sec.lastName,
          email: sec.email,
          mobile: sec.mobile,
          password: MIRAI_ADMIN_PASS,
          isPlatformAdmin: false,
          organisationId: org._id,
          primaryRole: sec.primaryRole,
          status: 'ACTIVE',
          isEmailVerified: true
        });
      }
    }

    // 3. PROPERTY: MiraiCloudItServices
    let prop = await Property.findOne({
      organisationId: org._id,
      $or: [{ code: MIRAI_PROP_CODE }, { name: MIRAI_PROP_NAME }]
    });

    if (!prop) {
      prop = await Property.create({
        organisationId: org._id,
        name: MIRAI_PROP_NAME,
        code: MIRAI_PROP_CODE,
        propertyType: 'COMMERCIAL',
        description: 'Mirai Cloud IT Services Global Technology Campus & Data Center Hub',
        address: 'Plot 18, Cyber Gateway, Hitech City, Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        pincode: '500081',
        propertyEmail: MIRAI_ADMIN_EMAIL,
        propertyPhone: '+91 9876543210',
        emergencyContact: '+91 9876543210',
        managerName: 'Naveen Tungana',
        managerContact: '+91 9876543210',
        totalBuiltUpArea: 350000,
        totalBuildings: 2,
        totalFloors: 6,
        operatingHours: '24/7',
        createdBy: adminUser._id
      });
      logger.info(`[MiraiSeed] Created Property: ${MIRAI_PROP_NAME} (${MIRAI_PROP_CODE})`);
    } else {
      if (prop.name !== MIRAI_PROP_NAME) {
        prop.name = MIRAI_PROP_NAME;
        await prop.save();
      }
    }


    // Link admin user's default active propertyId
    if (!adminUser.propertyId || adminUser.propertyId.toString() !== prop._id.toString()) {
      adminUser.propertyId = prop._id;
      await adminUser.save();
    }

    // 4. BUILDINGS
    let bldgA = await Building.findOne({ propertyId: prop._id, code: 'MTT-A' });
    if (!bldgA) {
      bldgA = await Building.create({
        organisationId: org._id,
        propertyId: prop._id,
        name: 'Mirai Tech Tower - Alpha',
        code: 'MTT-A',
        wings: ['East Wing', 'West Wing'],
        totalFloors: 10,
        totalUnits: 30,
        createdBy: adminUser._id
      });
    }

    let bldgB = await Building.findOne({ propertyId: prop._id, code: 'MIH-B' });
    if (!bldgB) {
      bldgB = await Building.create({
        organisationId: org._id,
        propertyId: prop._id,
        name: 'Mirai Innovation Hub - Beta',
        code: 'MIH-B',
        wings: ['Cloud Wing'],
        totalFloors: 6,
        totalUnits: 18,
        createdBy: adminUser._id
      });
    }

    // 5. FLOORS
    const floorsConfig = [
      { building: bldgA, num: 0, name: 'Ground Floor - Grand Lobby & Security Gateway' },
      { building: bldgA, num: 1, name: 'Level 1 - Enterprise Cloud NOC & Data Center' },
      { building: bldgA, num: 2, name: 'Level 2 - Software Engineering & DevOps Hub' },
      { building: bldgA, num: 3, name: 'Level 3 - AI Research & Executive CXO Suites' },
      { building: bldgB, num: 1, name: 'Level 1 - Collaborative Coworking & Startup Pods' },
      { building: bldgB, num: 2, name: 'Level 2 - High-Performance AI Compute Hub' }
    ];

    const floorDocs = {};
    for (const fc of floorsConfig) {
      const key = `${fc.building.code}_F${fc.num}`;
      let fl = await Floor.findOne({ propertyId: prop._id, buildingId: fc.building._id, floorNumber: fc.num });
      if (!fl) {
        fl = await Floor.create({
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: fc.building._id,
          floorNumber: fc.num,
          floorName: fc.name,
          rentableArea: 25000,
          createdBy: adminUser._id
        });
      }
      floorDocs[key] = fl;
    }

    // 6. UNITS / SPACES
    const unitsConfig = [
      {
        bldg: bldgA,
        floorKey: 'MTT-A_F1',
        num: 'Suite 101',
        name: 'NOC Data Center & Cloud Ops Hub',
        type: 'COMMERCIAL',
        carpet: 12500,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgA,
        floorKey: 'MTT-A_F1',
        num: 'Suite 102',
        name: 'DevOps & Cyber Security Command Center',
        type: 'COMMERCIAL',
        carpet: 9500,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgA,
        floorKey: 'MTT-A_F2',
        num: 'Suite 201',
        name: 'Mirai Core Engineering & AI Lab',
        type: 'COMMERCIAL',
        carpet: 15000,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgA,
        floorKey: 'MTT-A_F2',
        num: 'Suite 202',
        name: 'Enterprise Solutions & Cloud Architects Suite',
        type: 'COMMERCIAL',
        carpet: 11000,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgA,
        floorKey: 'MTT-A_F3',
        num: 'Suite 301',
        name: 'Executive Boardroom & CXO Suite',
        type: 'COMMERCIAL',
        carpet: 7500,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgB,
        floorKey: 'MIH-B_F1',
        num: 'Pod B101',
        name: 'Dedicated Coworking Pod Alpha',
        type: 'COWORKING',
        carpet: 4500,
        status: 'OCCUPIED'
      },
      {
        bldg: bldgB,
        floorKey: 'MIH-B_F1',
        num: 'Pod B102',
        name: 'Innovation Collaborative Workspace',
        type: 'COWORKING',
        carpet: 3500,
        status: 'AVAILABLE'
      }
    ];

    const unitDocs = {};
    for (const uc of unitsConfig) {
      let u = await Unit.findOne({ propertyId: prop._id, unitNumber: uc.num });
      const floorObj = floorDocs[uc.floorKey];
      if (!u) {
        u = await Unit.create({
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: uc.bldg._id,
          floorId: floorObj._id,
          unitNumber: uc.num,
          unitCode: `${uc.bldg.code}-${uc.num.replace(/\s+/g, '')}`,
          unitName: uc.name,
          unitType: uc.type,
          carpetArea: uc.carpet,
          builtUpArea: uc.carpet * 1.25,
          chargeableArea: uc.carpet * 1.25,
          rentableArea: uc.carpet * 1.25,
          status: uc.status,
          occupancyStatus: uc.status === 'OCCUPIED' ? 'OCCUPIED' : 'VACANT',
          createdBy: adminUser._id
        });
      }
      unitDocs[uc.num] = u;
    }

    // 7. TENANT COMPANIES & OCCUPANCIES
    let tenantCompany = await TenantCompany.findOne({ propertyId: prop._id, companyCode: 'MIRAI-CORP' });
    if (!tenantCompany) {
      tenantCompany = await TenantCompany.create({
        organisationId: org._id,
        propertyId: prop._id,
        companyName: 'Mirai Cloud IT Solutions Pvt Ltd',
        companyCode: 'MIRAI-CORP',
        contactPerson: 'Naveen Tungana',
        email: 'billing@miraiclouditservices.com',
        phone: '+91 9876543210',
        gstNumber: '36AAACM1234F1Z8',
        panNumber: 'AAACM1234F',
        registeredAddress: 'Plot 18, Cyber Gateway, Hitech City, Hyderabad',
        employeesCount: 250,
        status: 'ACTIVE',
        createdBy: adminUser._id
      });
    }

    let tenantClient = await TenantCompany.findOne({ propertyId: prop._id, companyCode: 'AGCP' });
    if (!tenantClient) {
      tenantClient = await TenantCompany.create({
        organisationId: org._id,
        propertyId: prop._id,
        companyName: 'Apex Global Cloud Partners',
        companyCode: 'AGCP',
        contactPerson: 'Arun Varma',
        email: 'partners@apexcloud.com',
        phone: '+91 9988776655',
        gstNumber: '36AABCA9876B1Z5',
        employeesCount: 65,
        status: 'ACTIVE',
        createdBy: adminUser._id
      });
    }

    // Occupancies
    const occupanciesConfig = [
      {
        unit: unitDocs['Suite 201'],
        code: 'OCC-MIRAI-201',
        name: 'Mirai Core Engineering Team',
        company: tenantCompany,
        rent: 250000,
        cam: 35000
      },
      {
        unit: unitDocs['Suite 101'],
        code: 'OCC-MIRAI-101',
        name: 'Mirai Cloud Infrastructure NOC',
        company: tenantCompany,
        rent: 180000,
        cam: 25000
      },
      {
        unit: unitDocs['Suite 202'],
        code: 'OCC-AGCP-202',
        name: 'Apex Global Cloud Solutions',
        company: tenantClient,
        rent: 160000,
        cam: 22000
      }
    ];

    for (const occ of occupanciesConfig) {
      if (occ.unit) {
        let o = await Occupancy.findOne({ propertyId: prop._id, occupancyCode: occ.code });
        if (!o) {
          await Occupancy.create({
            organisationId: org._id,
            propertyId: prop._id,
            buildingId: occ.unit.buildingId,
            floorId: occ.unit.floorId,
            unitId: occ.unit._id,
            occupancyCode: occ.code,
            propertyType: 'COMMERCIAL',
            occupantType: 'COMMERCIAL_TENANT',
            occupantName: occ.name,
            companyName: occ.company.companyName,
            tenantCompanyId: occ.company._id,
            email: occ.company.email,
            mobile: occ.company.phone,
            monthlyAmount: occ.rent,
            camCharges: occ.cam,
            securityDeposit: occ.rent * 3,
            startDate: new Date('2026-01-01'),
            endDate: new Date('2028-12-31'),
            status: 'ACTIVE',
            createdBy: adminUser._id
          });
        }
      }
    }

    // 8. VISITORS MODULE (Walk-in & Pre-registered)
    const visitorSamples = [
      {
        passCode: 'MP-MIRAI-001',
        visitorName: 'Ananya Sharma',
        mobile: '+91 9845112233',
        email: 'ananya.sharma@techcloud.com',
        visitorType: 'CLIENT',
        purpose: 'Quarterly Enterprise Cloud Infrastructure Review',
        hostName: 'Naveen Tungana',
        hostType: 'TENANT_ADMIN',
        hostUserId: adminUser._id,
        buildingId: bldgA._id,
        buildingName: bldgA.name,
        floorId: floorDocs['MTT-A_F2']?._id,
        floorName: floorDocs['MTT-A_F2']?.floorName,
        unitId: unitDocs['Suite 201']?._id,
        unitNumber: 'Suite 201',
        status: 'CHECKED_IN',
        checkInTime: new Date(Date.now() - 45 * 60 * 1000)
      },
      {
        passCode: 'MP-MIRAI-002',
        visitorName: 'Vikram Verma',
        mobile: '+91 9711223344',
        email: 'vikram.v@ciscofiber.com',
        visitorType: 'SERVICE_ENGINEER',
        purpose: '10Gbps Dark Fiber Link Testing & Calibration',
        hostName: 'Mirai Operations Team',
        hostType: 'TENANT_EMPLOYEE',
        hostUserId: adminUser._id,
        buildingId: bldgA._id,
        buildingName: bldgA.name,
        floorId: floorDocs['MTT-A_F1']?._id,
        floorName: floorDocs['MTT-A_F1']?.floorName,
        unitId: unitDocs['Suite 101']?._id,
        unitNumber: 'Suite 101',
        status: 'EXPECTED',
        hostApprovalStatus: 'APPROVED'
      },
      {
        passCode: 'MP-MIRAI-003',
        visitorName: 'Pooja Nair',
        mobile: '+91 9888112233',
        email: 'pooja.nair@awspartner.com',
        visitorType: 'BUSINESS_GUEST',
        purpose: 'High-Performance AI Cluster Architecture Meeting',
        hostName: 'Naveen Tungana',
        hostType: 'OFFICE_ADMIN',
        hostUserId: adminUser._id,
        buildingId: bldgA._id,
        buildingName: bldgA.name,
        floorId: floorDocs['MTT-A_F3']?._id,
        floorName: floorDocs['MTT-A_F3']?.floorName,
        unitId: unitDocs['Suite 301']?._id,
        unitNumber: 'Suite 301',
        status: 'EXPECTED'
      },
      {
        passCode: 'MP-MIRAI-004',
        visitorName: 'Rajesh Patel',
        mobile: '+91 9911223344',
        email: 'rajesh.p@hardwaretech.in',
        visitorType: 'VENDOR',
        purpose: 'Server Rack Delivery & Assembly (Walk-in)',
        hostName: 'Mirai Facility Support',
        hostType: 'SECURITY',
        hostUserId: adminUser._id,
        buildingId: bldgA._id,
        buildingName: bldgA.name,
        floorId: floorDocs['MTT-A_F1']?._id,
        floorName: floorDocs['MTT-A_F1']?.floorName,
        unitId: unitDocs['Suite 102']?._id,
        unitNumber: 'Suite 102',
        status: 'CHECKED_IN',
        checkInTime: new Date(Date.now() - 20 * 60 * 1000)
      }
    ];

    for (const vs of visitorSamples) {
      const existingV = await Visitor.findOne({ propertyId: prop._id, passCode: vs.passCode });
      if (!existingV) {
        await Visitor.create({
          organisationId: org._id,
          propertyId: prop._id,
          propertyType: 'COMMERCIAL',
          propertyName: prop.name,
          ...vs
        });
      }
    }

    // 9. OPERATIONS / COMPLAINTS / WORK ORDERS
    const existingComplaints = await Complaint.countDocuments({ propertyId: prop._id });
    if (existingComplaints === 0) {
      const complaintSamples = [
        {
          complaintNumber: 'CMP-MIRAI-001',
          title: 'Server Room Precision HVAC Temperature Calibration',
          category: 'HVAC',
          description: 'NOC Data Center precision cooling unit 2 requires scheduled thermostat calibration to maintain 18°C.',
          priority: 'HIGH',
          status: 'IN_PROGRESS',
          raisedByUserId: adminUser._id,
          raisedByName: 'Naveen Tungana',
          raisedByContact: '+91 9876543210',
          assignedStaffId: adminUser._id,
          assignedStaffName: 'Mirai Facilities Engineering Team'
        },
        {
          complaintNumber: 'CMP-MIRAI-002',
          title: '10Gbps Redundant Leased Line Latency Audit',
          category: 'INTERNET',
          description: 'Primary ISP gateway route inspection completed. Optical fiber link stable with <2ms jitter.',
          priority: 'MEDIUM',
          status: 'RESOLVED',
          raisedByUserId: adminUser._id,
          raisedByName: 'Network Ops',
          resolutionDetails: 'Cleaned optic transceiver and verified 10Gbps throughput on primary carrier.',
          resolvedAt: new Date(Date.now() - 3600000)
        },
        {
          complaintNumber: 'CMP-MIRAI-003',
          title: 'Gate 1 Turnstile Smart Biometric Sensor Firmware Update',
          category: 'SECURITY',
          description: 'Scheduled edge firmware patch for visitor fast-lane QR & RFID turnstiles.',
          priority: 'LOW',
          status: 'OPEN',
          raisedByUserId: adminUser._id,
          raisedByName: 'Security Control Room'
        },
        {
          complaintNumber: 'CMP-MIRAI-004',
          title: '500kVA UPS Central Battery Bank Health Inspection',
          category: 'ELECTRICAL',
          description: 'Quarterly load testing and cell internal resistance audit across all battery banks.',
          priority: 'HIGH',
          status: 'RESOLVED',
          raisedByUserId: adminUser._id,
          raisedByName: 'Naveen Tungana',
          resolutionDetails: 'Load bank test passed at 100% rated capacity for 45 minutes.',
          resolvedAt: new Date(Date.now() - 7200000)
        }
      ];

      for (const cs of complaintSamples) {
        await Complaint.create({
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: bldgA._id,
          unitId: unitDocs['Suite 101']?._id,
          createdBy: adminUser._id,
          ...cs
        });
      }
      logger.info(`[MiraiSeed] Seeded ${complaintSamples.length} Maintenance tickets for ${MIRAI_PROP_NAME}`);
    }

    // 10. INVOICES & BILLING
    const existingInvoices = await Invoice.countDocuments({ propertyId: prop._id });
    if (existingInvoices === 0) {
      const invoiceSamples = [
        {
          invoiceNumber: 'INV-MIRAI-2026-001',
          invoiceType: 'RENT',
          tenantCompanyId: tenantCompany._id,
          unitId: unitDocs['Suite 201']?._id,
          billingPeriod: 'November 2026',
          dueDate: new Date(Date.now() + 15 * 86400000),
          items: [
            { description: 'Suite 201 - Enterprise Dedicated Cloud Space Lease', rate: 250000, amount: 250000 }
          ],
          subtotal: 250000,
          taxPercent: 18,
          taxAmount: 45000,
          totalAmount: 295000,
          paidAmount: 295000,
          balanceAmount: 0,
          paymentStatus: 'PAID',
          notes: 'Paid via Cashfree Automated Gateway'
        },
        {
          invoiceNumber: 'INV-MIRAI-2026-002',
          invoiceType: 'CAM',
          tenantCompanyId: tenantCompany._id,
          unitId: unitDocs['Suite 101']?._id,
          billingPeriod: 'November 2026',
          dueDate: new Date(Date.now() + 10 * 86400000),
          items: [
            { description: 'Precision Cooling & NOC Common Area Maintenance', rate: 65000, amount: 65000 }
          ],
          subtotal: 65000,
          taxPercent: 18,
          taxAmount: 11700,
          totalAmount: 76700,
          paidAmount: 0,
          balanceAmount: 76700,
          paymentStatus: 'PENDING'
        },
        {
          invoiceNumber: 'INV-MIRAI-2026-003',
          invoiceType: 'UTILITY',
          tenantCompanyId: tenantClient._id,
          unitId: unitDocs['Suite 202']?._id,
          billingPeriod: 'November 2026',
          dueDate: new Date(Date.now() + 7 * 86400000),
          items: [
            { description: 'Redundant 10Gbps Dedicated Leased Line & Power Backing', rate: 45000, amount: 45000 }
          ],
          subtotal: 45000,
          taxPercent: 18,
          taxAmount: 8100,
          totalAmount: 53100,
          paidAmount: 0,
          balanceAmount: 53100,
          paymentStatus: 'PENDING'
        }
      ];

      for (const inv of invoiceSamples) {
        await Invoice.create({
          organisationId: org._id,
          propertyId: prop._id,
          createdBy: adminUser._id,
          ...inv
        });
      }
      logger.info(`[MiraiSeed] Seeded ${invoiceSamples.length} Invoices for ${MIRAI_PROP_NAME}`);
    }

    // 11. CCTV DEVICES & CHANNELS
    const existingCctv = await CctvDevice.countDocuments({ propertyId: prop._id });
    if (existingCctv === 0) {
      const gateNvr = await CctvDevice.create({
        organisationId: org._id,
        propertyId: prop._id,
        buildingId: bldgA._id,
        name: 'Mirai Cloud IT Park - Main Gate NVR',
        deviceType: 'NVR',
        vendor: 'HIKVISION',
        model: 'DS-7732NI-I4/16P',
        ipAddress: '192.168.10.50',
        httpPort: 80,
        rtspPort: 554,
        totalChannels: 16,
        status: 'ONLINE',
        username: 'admin',
        credentialsEncrypted: encryptCredentials('AdminCamera@2026'),
        zoneId: 'MAIN_ENTRANCE',
        locationDescription: 'Security Command Center - Main Barrier Gate',
        createdBy: adminUser._id
      });

      await CctvChannel.create([
        {
          deviceId: gateNvr._id,
          channelNumber: 1,
          channelName: 'Main Entrance Vehicle Barrier & ANPR Cam',
          cameraType: 'ANPR_LPR',
          propertyId: prop._id,
          buildingId: bldgA._id,
          zoneId: 'MAIN_GATE',
          onlineStatus: 'ONLINE'
        },
        {
          deviceId: gateNvr._id,
          channelNumber: 2,
          channelName: 'Grand Lobby Visitor Turnstile Cam',
          cameraType: 'DOME',
          propertyId: prop._id,
          buildingId: bldgA._id,
          zoneId: 'LOBBY',
          onlineStatus: 'ONLINE'
        }
      ]);

      const nocNvr = await CctvDevice.create({
        organisationId: org._id,
        propertyId: prop._id,
        buildingId: bldgA._id,
        name: 'Mirai Cloud Data Center - Core Vault NVR',
        deviceType: 'NVR',
        vendor: 'DAHUA',
        model: 'NVR5216-16P-4KS2E',
        ipAddress: '192.168.10.60',
        httpPort: 80,
        rtspPort: 554,
        totalChannels: 8,
        status: 'ONLINE',
        username: 'admin',
        credentialsEncrypted: encryptCredentials('AdminCamera@2026'),
        zoneId: 'DATA_CENTER',
        locationDescription: 'NOC Data Center Level 1 Restricted Server Vault',
        createdBy: adminUser._id
      });

      await CctvChannel.create([
        {
          deviceId: nocNvr._id,
          channelNumber: 1,
          channelName: 'Server Room NOC - Biometric Vault Cam',
          cameraType: 'BULLET',
          propertyId: prop._id,
          buildingId: bldgA._id,
          zoneId: 'SERVER_ROOM',
          onlineStatus: 'ONLINE'
        },
        {
          deviceId: nocNvr._id,
          channelNumber: 2,
          channelName: 'Floor 2 - AI Engineering Hub Cam',
          cameraType: 'TURRET',
          propertyId: prop._id,
          buildingId: bldgA._id,
          zoneId: 'ENGINEERING_WING',
          onlineStatus: 'ONLINE'
        }
      ]);

      logger.info(`[MiraiSeed] Seeded CCTV devices and channels for ${MIRAI_PROP_NAME}`);
    }

    // 12. AMENITIES & PARKING
    const existingAmenities = await Amenity.countDocuments({ propertyId: prop._id });
    if (existingAmenities === 0) {
      await Amenity.create([
        {
          organisationId: org._id,
          propertyId: prop._id,
          name: 'Executive Boardroom & Video Telepresence Suite',
          code: 'EXEC-BOARD',
          category: 'Conference Hall',
          location: 'Building A, Floor 3',
          capacity: 30,
          status: 'ACTIVE',
          createdBy: adminUser._id
        },
        {
          organisationId: org._id,
          propertyId: prop._id,
          name: 'High-Performance AI Compute Hub & Sandbox',
          code: 'AI-COMPUTE',
          category: 'Innovation Lab',
          location: 'Building B, Floor 2',
          capacity: 20,
          status: 'ACTIVE',
          createdBy: adminUser._id
        },
        {
          organisationId: org._id,
          propertyId: prop._id,
          name: 'Mirai Cloud Rooftop Sky Lounge & Cafeteria',
          code: 'SKY-LOUNGE',
          category: 'Cafeteria',
          location: 'Building A, Floor 10',
          capacity: 150,
          status: 'ACTIVE',
          createdBy: adminUser._id
        }
      ]);
    }

    const existingParking = await ParkingSlot.countDocuments({ propertyId: prop._id });
    if (existingParking === 0) {
      await ParkingSlot.create([
        {
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: bldgA._id,
          slotNumber: 'EV-01',
          slotType: 'EV_CHARGING',
          floorArea: 'Basement 1',
          assignedToName: 'Mirai Executive Fleet',
          vehicleNumber: 'TS 09 AB 2026',
          status: 'OCCUPIED',
          createdBy: adminUser._id
        },
        {
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: bldgA._id,
          slotNumber: 'B1-P10',
          slotType: 'VIP',
          floorArea: 'Basement 1',
          assignedToName: 'Naveen Tungana',
          status: 'OCCUPIED',
          createdBy: adminUser._id
        },
        {
          organisationId: org._id,
          propertyId: prop._id,
          buildingId: bldgA._id,
          slotNumber: 'B1-P11',
          slotType: 'VISITOR',
          floorArea: 'Basement 1',
          assignedToName: 'Visitor Priority Slot',
          status: 'AVAILABLE',
          createdBy: adminUser._id
        }
      ]);
    }

    logger.info(`[MiraiSeed] Successfully verified and populated Mirai Cloud IT Solutions (${MIRAI_PROP_NAME}) speed data!`);
    return {
      success: true,
      organisation: { _id: org._id, name: org.name, code: org.code },
      property: { _id: prop._id, name: prop.name, code: prop.code },
      user: { _id: adminUser._id, email: adminUser.email, role: adminUser.primaryRole }
    };
  } catch (error) {
    logger.error('[MiraiSeed] Error ensuring Mirai Cloud data: %o', error);
    throw error;
  }
};

module.exports = {
  ensureMiraiCloudData,
  MIRAI_ORG_NAME,
  MIRAI_PROP_NAME,
  MIRAI_ADMIN_EMAIL,
  MIRAI_ADMIN_PASS
};
