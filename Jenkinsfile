def runCmd(String cmd) {
    if (isUnix()) {
        sh cmd
    } else {
        bat cmd
    }
}

pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    triggers {
        pollSCM('* * * * *')
    }

    parameters {
        choice(
            name: 'DEPLOY_TARGET',
            choices: ['docker-compose', 'kubernetes-helm'],
            description: 'Target environment for automated deployment (Task 7)'
        )
        string(
            name: 'REGISTRY',
            defaultValue: 'ghcr.io/freshmart-kigali',
            description: 'Container registry prefix'
        )
        string(
            name: 'FRONTEND_PORT',
            defaultValue: '8088',
            description: 'Host port for FreshMart Web Frontend (8088 avoids conflict with Jenkins on 8080)'
        )
    }

    environment {
        APP_VERSION = "1.0.${BUILD_NUMBER}"
        BACKEND_IMAGE = "${params.REGISTRY ?: 'ghcr.io/freshmart-kigali'}/freshmart-backend"
        FRONTEND_IMAGE = "${params.REGISTRY ?: 'ghcr.io/freshmart-kigali'}/freshmart-frontend"
        FRONTEND_PORT = "${params.FRONTEND_PORT ?: '8088'}"
        CI = "true"
    }

    stages {
        // Task 3: Checkout & Build Stage
        stage('Checkout') {
            steps {
                checkout scm
                runCmd('git rev-parse --short HEAD > .git_sha || echo local > .git_sha')
            }
        }

        stage('Install & Lint') {
            parallel {
                stage('Backend Dependencies & Lint') {
                    steps {
                        dir('backend') {
                            runCmd('npm ci')
                            runCmd('npm run lint')
                        }
                    }
                }
                stage('Frontend Lint') {
                    steps {
                        dir('frontend') {
                            runCmd('npm run lint')
                        }
                    }
                }
            }
        }

        // Task 4: Automated Unit & Integration Tests
        stage('Unit Tests') {
            parallel {
                stage('Backend Unit Tests') {
                    steps {
                        dir('backend') {
                            runCmd('npx jest tests/unit --ci --reporters=default --reporters=jest-junit')
                        }
                    }
                    post {
                        always {
                            junit allowEmptyResults: true, testResults: 'backend/junit.xml'
                        }
                    }
                }
                stage('Frontend Unit Tests') {
                    steps {
                        dir('frontend') {
                            runCmd('npm test')
                        }
                    }
                }
            }
        }

        stage('Integration Tests') {
            steps {
                dir('backend') {
                    runCmd('npx jest tests/integration --ci --reporters=default --reporters=jest-junit --coverage')
                }
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'backend/junit.xml'
                }
            }
        }

        // Task 5: Static Application Security Testing (SAST) & Image Scanning
        stage('SAST & Security Scan') {
            parallel {
                stage('Dependency Audit (npm audit)') {
                    steps {
                        dir('backend') {
                            runCmd('npm audit --omit=dev --audit-level=high')
                        }
                    }
                }
                stage('Semgrep SAST') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh '''
                                  if command -v semgrep >/dev/null 2>&1; then
                                    semgrep scan --config security/semgrep-rules.yml --error --exclude node_modules backend/src frontend/public
                                  else
                                    docker run --rm -v "${WORKSPACE}:/src" returntocorp/semgrep:latest semgrep scan --config /src/security/semgrep-rules.yml --error --exclude node_modules /src/backend/src /src/frontend/public
                                  fi
                                '''
                            } else {
                                bat "docker run --rm -v \"${WORKSPACE}:/src\" returntocorp/semgrep:latest semgrep scan --config /src/security/semgrep-rules.yml --error --exclude node_modules /src/backend/src /src/frontend/public"
                            }
                        }
                    }
                }
            }
        }

        // Task 3 (cont.): Docker Build Stage
        stage('Build Docker Images') {
            steps {
                runCmd("docker build -t ${BACKEND_IMAGE}:${APP_VERSION} -t freshmart-backend:${APP_VERSION} ./backend")
                runCmd("docker build -t ${FRONTEND_IMAGE}:${APP_VERSION} -t freshmart-frontend:${APP_VERSION} ./frontend")
            }
        }

        stage('Container Vulnerability Scan (Trivy)') {
            steps {
                script {
                    if (isUnix()) {
                        sh """
                          if command -v trivy >/dev/null 2>&1; then
                            TRIVY_DB_FLAG="--timeout 15m"
                            if [ -f /root/.cache/trivy/db/trivy.db ]; then TRIVY_DB_FLAG="--skip-db-update"; fi
                            trivy image \${TRIVY_DB_FLAG} --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-backend:${APP_VERSION}
                            trivy image --skip-db-update --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-frontend:${APP_VERSION}
                          else
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-backend:${APP_VERSION}
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-frontend:${APP_VERSION}
                          fi
                        """
                    } else {
                        bat "docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-backend:${APP_VERSION}"
                        bat "docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-frontend:${APP_VERSION}"
                    }
                }
            }
        }

        // Task 7: Automated Deployment with Jenkins (Zero-Downtime Strategy)
        stage('Deploy to FreshMart System') {
            steps {
                script {
                    def target = params.DEPLOY_TARGET ?: 'docker-compose'
                    if (target == 'docker-compose') {
                        runCmd('docker compose -p freshmart up -d --no-deps --build backend frontend')
                    } else {
                        if (isUnix()) {
                            sh """
                              if docker ps --format '{{.Names}}' | grep -qx minikube; then
                                docker save freshmart-backend:${APP_VERSION} | docker exec -i minikube ctr -n k8s.io images import -
                                docker save freshmart-frontend:${APP_VERSION} | docker exec -i minikube ctr -n k8s.io images import -
                              fi
                              helm upgrade --install freshmart ./helm/freshmart \
                                --namespace freshmart-helm --create-namespace \
                                --set postgres.enabled=false \
                                --set externalDatabase.host=host.docker.internal \
                                --set externalDatabase.port=5433 \
                                --set frontend.service.nodePort=30081 \
                                --set backend.image.repository=freshmart-backend \
                                --set backend.image.tag=${APP_VERSION} \
                                --set frontend.image.repository=freshmart-frontend \
                                --set frontend.image.tag=${APP_VERSION} \
                                --wait --timeout 5m
                            """
                        } else {
                            bat "minikube image load freshmart-backend:${APP_VERSION} && minikube image load freshmart-frontend:${APP_VERSION}"
                            bat "helm upgrade --install freshmart ./helm/freshmart --namespace freshmart-helm --create-namespace --set postgres.enabled=false --set externalDatabase.host=host.docker.internal --set externalDatabase.port=5433 --set frontend.service.nodePort=30081 --set backend.image.repository=freshmart-backend --set backend.image.tag=${APP_VERSION} --set frontend.image.repository=freshmart-frontend --set frontend.image.tag=${APP_VERSION} --wait --timeout 5m"
                        }
                    }
                }
            }
        }

        stage('Post-Deploy Smoke Test') {
            steps {
                script {
                    def target = params.DEPLOY_TARGET ?: 'docker-compose'
                    def fePort = params.FRONTEND_PORT ?: '8088'
                    def targetHost = fileExists('/.dockerenv') ? 'host.docker.internal' : '127.0.0.1'
                    if (target == 'docker-compose') {
                        runCmd('node -e "setTimeout(function(){}, 5000)"')
                        runCmd("node -e \"fetch('http://${targetHost}:4000/health').then(function(r){if(!r.ok)process.exit(1)})\"")
                        runCmd("node -e \"fetch('http://${targetHost}:4000/ready').then(function(r){if(!r.ok)process.exit(1)})\"")
                        runCmd("node -e \"fetch('http://${targetHost}:${fePort}/nginx-health').then(function(r){if(!r.ok)process.exit(1)})\"")
                    } else {
                        runCmd('kubectl rollout status deployment/freshmart-backend -n freshmart-helm --timeout=120s')
                        runCmd('kubectl rollout status deployment/freshmart-frontend -n freshmart-helm --timeout=120s')
                        runCmd('kubectl exec -n freshmart-helm deploy/freshmart-backend -- wget -qO- http://127.0.0.1:4000/ready')
                        runCmd('kubectl exec -n freshmart-helm deploy/freshmart-frontend -- wget -qO- http://127.0.0.1/nginx-health')
                    }
                }
            }
        }
    }

    post {
        success {
            echo "FreshMart pipeline succeeded for version ${APP_VERSION} (target: ${params.DEPLOY_TARGET})"
        }
        failure {
            echo "FreshMart pipeline failed. Check test, SAST, or deployment logs."
        }
    }
}
